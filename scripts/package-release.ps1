$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$output = Join-Path $root 'release'
[System.IO.Directory]::CreateDirectory($output) | Out-Null
$target = Join-Path $output ("NextHire-AI-Preview-{0}.zip" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
Add-Type -AssemblyName System.IO.Compression.FileSystem

# Only app source and public configuration templates belong in a release.
$entries = @('package.json', 'package-lock.json', 'index.html', 'vite.config.js',
  '.gitignore', 'hosted.env.example', 'TESTING.md', 'DEPLOYMENT.md', 'public/mark.svg', 'README.md', 'render.yaml',
  'src/assets/interview.webp', 'src/assets/montage.webp', 'scripts/package-release.ps1')
foreach ($folder in @('api','src','test','scripts')) {
  foreach ($file in Get-ChildItem -LiteralPath (Join-Path $root $folder) -File) {
    if ($file.Extension -in '.js','.jsx','.css') { $entries += "$folder/$($file.Name)" }
  }
}
$zip = [System.IO.Compression.ZipFile]::Open($target, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($entry in $entries) {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $root $entry), $entry) | Out-Null
  }
} finally {
  $zip.Dispose()
}
Write-Output $target
