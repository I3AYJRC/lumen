param(
  [Parameter(Mandatory=$true)][string]$Url,
  [Parameter(Mandatory=$true)][string]$Out,
  [string]$Js = "",
  [string]$Moves = "",
  [int]$SettleMs = 1200,
  [int]$Width = 1440,
  [int]$Height = 900,
  [int]$Port = 9333
)

$ErrorActionPreference = "Stop"
$profile = Join-Path $env:TEMP "cdp-profile-$Port"
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"

$proc = Start-Process -FilePath $chrome -PassThru -ArgumentList @(
  "--headless=new",
  "--remote-debugging-port=$Port",
  "--user-data-dir=$profile",
  "--no-first-run",
  "--no-default-browser-check",
  "--hide-scrollbars",
  "--force-device-scale-factor=1",
  "--window-size=$Width,$Height",
  "about:blank"
)

# wait for the devtools endpoint
$ok = $false
for ($i = 0; $i -lt 60; $i++) {
  try {
    $null = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/json/version" -UseBasicParsing -TimeoutSec 2
    $ok = $true; break
  } catch { Start-Sleep -Milliseconds 250 }
}
if (-not $ok) { throw "devtools endpoint did not come up" }

function Send-Cdp($ws, $id, $method, $params) {
  $payload = @{ id = $id; method = $method; params = $params } | ConvertTo-Json -Depth 12 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($payload)
  $seg = [ArraySegment[byte]]::new($bytes)
  $ws.SendAsync($seg, [Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).Wait()
}

function Receive-Cdp($ws, $id) {
  $buf = New-Object byte[] 262144
  $deadline = [DateTime]::UtcNow.AddSeconds(30)
  while ([DateTime]::UtcNow -lt $deadline) {
    $ms = New-Object IO.MemoryStream
    do {
      $seg = [ArraySegment[byte]]::new($buf)
      $r = $ws.ReceiveAsync($seg, [Threading.CancellationToken]::None).Result
      if ($r.MessageType -eq [Net.WebSockets.WebSocketMessageType]::Close) { throw "socket closed" }
      $ms.Write($buf, 0, $r.Count)
    } while (-not $r.EndOfMessage)
    $txt = [Text.Encoding]::UTF8.GetString($ms.ToArray())
    $obj = $txt | ConvertFrom-Json
    if ($obj.id -eq $id) { return $obj }
  }
  throw "timeout waiting for id $id"
}

try {
  $target = Invoke-RestMethod -Method Put -Uri "http://127.0.0.1:$Port/json/new?about:blank"
  $wsUrl = $target.webSocketDebuggerUrl

  $ws = [Net.WebSockets.ClientWebSocket]::new()
  $ws.ConnectAsync([Uri]$wsUrl, [Threading.CancellationToken]::None).Wait()

  Send-Cdp $ws 1 "Page.enable" @{}
  $null = Receive-Cdp $ws 1

  Send-Cdp $ws 2 "Emulation.setDeviceMetricsOverride" @{ width = $Width; height = $Height; deviceScaleFactor = 1; mobile = $false }
  $null = Receive-Cdp $ws 2

  Send-Cdp $ws 3 "Page.navigate" @{ url = $Url }
  $null = Receive-Cdp $ws 3

  Start-Sleep -Milliseconds $SettleMs

  $mid = 10
  if ($Moves -ne "") {
    foreach ($pair in $Moves.Split("|")) {
      $xy = $pair.Split(",")
      $mx = [double]$xy[0]; $my = [double]$xy[1]
      Send-Cdp $ws $mid "Input.dispatchMouseEvent" @{ type = "mouseMoved"; x = $mx; y = $my; button = "none"; buttons = 0 }
      $null = Receive-Cdp $ws $mid
      $mid++
      Start-Sleep -Milliseconds 90
    }
  }

  if ($Js -ne "") {
    Send-Cdp $ws 4 "Runtime.evaluate" @{ expression = $Js; awaitPromise = $true; returnByValue = $true }
    $res = Receive-Cdp $ws 4
    if ($res.result.exceptionDetails) { Write-Output ("js error: " + ($res.result.exceptionDetails.text)) }
    Start-Sleep -Milliseconds 250
  }

  Send-Cdp $ws 5 "Page.captureScreenshot" @{ format = "png"; captureBeyondViewport = $false }
  $shot = Receive-Cdp $ws 5

  $bytes = [Convert]::FromBase64String($shot.result.data)
  [IO.File]::WriteAllBytes($Out, $bytes)
  Write-Output ("saved " + $Out + " " + $bytes.Length + " bytes")

  $ws.Dispose()
} finally {
  if ($proc -and -not $proc.HasExited) { $proc.Kill() }
  Remove-Item -Recurse -Force $profile -ErrorAction SilentlyContinue
}
