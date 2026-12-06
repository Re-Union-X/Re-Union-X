# IP of this PC on the LAN, for the bench: the guest reaches the server there (run-server.ps1 KHUX_PUBLIC_URL, phaseb-guest.sh).
# The PC takes its IP by DHCP (since 06-12-2026), so it is detected at every start: the adapter that is up and has an IPv4
# default gateway; KHUX_HOST_IP overrides it (e.g. with a VPN up).
# server/certs/server.crt must list the IP in its subjectAltName (the client checks it on the https URLs of KHUX_PUBLIC_URL):
# when it is missing the script adds it to san.cnf and signs the certificate again with the local CA already installed in the
# guest, with the original validity 2020-01-01 .. 2035-12-31 (the guest clock is in 2021: a certificate dated today would be
# «not yet valid»). The previous certificate is kept as server.crt.bak.
#   .\host-ip.ps1            prints the IP (and fixes the certificate if needed)
#   .\host-ip.ps1 -Guest     also runs phaseb-guest.sh with it (MANDATORY after every emulator start)
param([switch]$Guest)
$ErrorActionPreference = 'Stop'
$repo = Split-Path (Split-Path (Split-Path $PSScriptRoot))
$certs = Join-Path $repo 'server\certs'

if ($env:KHUX_HOST_IP) { $ip = $env:KHUX_HOST_IP } else {
  $ip = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
    ForEach-Object { $_.IPv4Address.IPAddress } | Where-Object { $_ -and $_ -notmatch '^169\.254\.' } | Select-Object -First 1
}
if (-not $ip) { throw 'no LAN IPv4 with a default gateway: set KHUX_HOST_IP' }

$openssl = (Get-Command openssl -ErrorAction SilentlyContinue).Source
if (-not $openssl) { $openssl = 'C:\Program Files\Git\usr\bin\openssl.exe' }
$crt = Join-Path $certs 'server.crt'
$san = & $openssl x509 -in $crt -noout -ext subjectAltName 2>$null | Out-String
if ($san -notmatch "IP Address:$([regex]::Escape($ip))(\s|,|$)") {
  Write-Host "server.crt does not list $ip`: signing it again with the local CA"
  $cnf = Join-Path $certs 'san.cnf'
  $lines = Get-Content $cnf
  $n = ($lines | Where-Object { $_ -match '^IP\.(\d+)\s*=' } | ForEach-Object { [int]($_ -replace '^IP\.(\d+).*', '$1') } | Measure-Object -Maximum).Maximum + 1
  Add-Content -Encoding ascii $cnf "IP.$n  = $ip"
  $work = 'D:\Progetto_Restauro_KH_UX\tmp\certs_ca'
  New-Item -ItemType Directory -Force "$work\ca" | Out-Null
  if (-not (Test-Path "$work\ca\index.txt")) { Set-Content -Encoding ascii "$work\ca\index.txt" '' -NoNewline }
  if (-not (Test-Path "$work\ca\serial")) { Set-Content -Encoding ascii "$work\ca\serial" ('{0:X4}' -f (Get-Random -Minimum 4096 -Maximum 65535)) }
  $w = $work -replace '\\', '/'
  Set-Content -Encoding ascii "$work\ca.cnf" @"
[ca]
default_ca = myca
[myca]
dir = $w/ca
database = $w/ca/index.txt
serial = $w/ca/serial
new_certs_dir = $w/ca
default_md = sha256
policy = pol
copy_extensions = none
unique_subject = no
[pol]
commonName = supplied
"@
  & $openssl req -new -key (Join-Path $certs 'server.key') -config $cnf -out "$work\server.csr"
  if ($LASTEXITCODE) { throw 'openssl req failed' }
  & $openssl ca -batch -config "$work\ca.cnf" -cert (Join-Path $certs 'ca.crt') -keyfile (Join-Path $certs 'ca.key') -in "$work\server.csr" `
    -out "$work\server_new.crt" -startdate 20200101000000Z -enddate 20351231000000Z -extfile $cnf -extensions ext -notext 2>$null
  if ($LASTEXITCODE) { throw 'openssl ca failed' }
  Copy-Item -Force $crt "$crt.bak"
  Copy-Item -Force "$work\server_new.crt" $crt
  Write-Host "server.crt now lists $ip (previous one in server.crt.bak)"
}
if ($Guest) {
  & 'D:\Progetto_Restauro_KH_UX\LDPlayer\LDPlayer9\ld.exe' -s 0 "sh /mnt/shared/Misc/phaseb-guest.sh $ip" | Out-Host
}
$ip
