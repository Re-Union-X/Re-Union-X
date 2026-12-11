# Fa scaricare al client l'ultima versione delle risorse (resource_data\<N>, es. 4 con le
# mappe generate). Il client chiede le risorse (azione 28) solo se il tutorial risulta
# finito: il server parte una volta con -TutorialFinished, l'app scarica (Download), poi
# server e app ripartono normali (relogin.ps1). Il download completo e' di ~2,3 GB.
#   .\update-resources.ps1 [-Revision N]
# -Revision = BASE della revisione del master (run-server.ps1)
param([int]$Revision = 480, [string]$Save)  # -Save: the bench save relogin starts on after the install (none: server\save\player.json)
$repo = Split-Path (Split-Path (Split-Path $PSScriptRoot))
$log = 'D:\Progetto_Restauro_KH_UX\logs\server.log'
Set-Location $repo
# I-396 (08-12): the install session runs on the bench save too: on player.json the client resumed its unfinished stage-160310
# battle (/stage/start) and crashed on every install (the «first start after an install» crash); relogin, on -Save, never did
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Confirm:$false
Start-Sleep 1
$null = Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSScriptRoot\run-server.ps1`" -Revision $Revision -TutorialFinished$(if ($Save) { " -Save $Save" })" }
Start-Sleep 5
& .\tools\ldplayer\bench_start.ps1 -Out $log -Shot 'upd' -Settle 10 | Select-Object -Last 2
# attesa della fine del download: nessuna nuova richiesta di file per 20 s
$last = 0; $quiet = 0
for ($t = 0; $t -lt 600 -and $quiet -lt 20; $t += 5) {
    Start-Sleep 5
    $n = @(Get-Content $log | Select-String 'GET /resource/').Count
    if ($n -gt $last) { $last = $n; $quiet = 0 } else { $quiet += 5 }
}
"file di risorse scaricati: $last"
# poi l'installazione (concatenazione in files/r/misc.mp4[.N] e misc.png) dura minuti:
# interromperla lascia le risorse a meta' (la home non trova piu' i suoi layout). Si
# attende che i file del guest abbiano le dimensioni dell'ultima versione.
. .\tools\ldplayer\bench_lib.ps1
$res = 'D:\Progetto_Restauro_KH_UX\resource_data'
$ver = Get-ChildItem $res -Directory | Where-Object Name -match '^\d+$' | Sort-Object { [int]$_.Name } | Select-Object -Last 1
# dati installati = pezzi di tutta la catena (versioni incrementali: base.txt -> versione precedente)
$wantData = 0; $n = [int]$ver.Name
while ($true) {
    $wantData += (Get-ChildItem "$res\$n\data" | Measure-Object Length -Sum).Sum
    if (-not (Test-Path "$res\$n\base.txt")) { break }
    $n = [int](Get-Content "$res\$n\base.txt" | Select-Object -First 1).Trim()
}
$wantIndex = (Get-ChildItem "$($ver.FullName)\index" | Measure-Object Length -Sum).Sum
$r = '/data/data/com.square_enix.android_googleplay.khuxww/files/r'
for ($t = 0; $t -lt 900; $t += 10) {
    $sizes = @(Sh "stat -c '%n %s' $r/misc.mp4 $r/misc.mp4.* $r/misc.png 2>/dev/null")
    $data = ($sizes | Where-Object { $_ -match 'misc\.mp4' } | ForEach-Object { [int64](($_ -split ' ')[-1]) } | Measure-Object -Sum).Sum
    $index = ($sizes | Where-Object { $_ -match 'misc\.png' } | ForEach-Object { [int64](($_ -split ' ')[-1]) } | Measure-Object -Sum).Sum
    if ($data -eq $wantData -and $index -eq $wantIndex) { "installate: dati $data, indice $index ($t s)"; break }
    Start-Sleep 10
}
# the script never taps KHUX START (200,1020) nor Download (1220,715): with nobody tapping, the guest keeps the
# previous version and the sizes stay at the old chain (14-11: resources 123 «failed» twice this way, then
# installed fine once Download was tapped)
if ($data -ne $wantData -or $index -ne $wantIndex) { throw "installazione incompleta: dati $data/$wantData, indice $index/$wantIndex (toccato Download (1220,715)?)" }
Start-Sleep 5
# I-396: the game dies right after the install (06-12, resources 258: no pid, tombstone_04) and relogin's launch clears
# logcat and /data/tombstones: keep them first in D:\Progetto_Restauro_KH_UX\tmp\first_start_crash\<time>_install
$tomb = ShRoot 'ls /data/tombstones 2>/dev/null'
if (-not (AppAlive) -or ($tomb -match 'tombstone_')) {
    $dir = Join-Path 'D:\Progetto_Restauro_KH_UX\tmp\first_start_crash' ((Get-Date -Format 'yyyyMMdd_HHmmss') + '_install'); New-Item -ItemType Directory -Force $dir | Out-Null
    Sh 'logcat -d -b main,system,crash -v threadtime' 120 | Set-Content -Encoding utf8 (Join-Path $dir 'logcat.txt')
    ShRoot 'ls -l /data/tombstones; for f in /data/tombstones/tombstone_*; do echo "== $f"; head -400 $f; done' | Set-Content -Encoding utf8 (Join-Path $dir 'tombstones.txt')
    Copy-Item $log (Join-Path $dir 'server.log') -ErrorAction SilentlyContinue
    ("alive: {0}; resources {1} installed" -f [bool](AppAlive), $ver.Name) | Set-Content (Join-Path $dir 'when.txt')
    "I-396 evidence kept in $dir"
}
$rl = @{ Tag = 'upd_home'; Revision = $Revision }; if ($Save) { $rl.Save = $Save }
& "$PSScriptRoot\relogin.ps1" @rl | Select-Object -Last 1
