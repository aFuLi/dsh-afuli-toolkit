param(
  [string]$ModelDir = (Join-Path $HOME '.dsh\speech-to-text\qwen3-asr-0.6b\models\sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25'),
  [string[]]$Sources = @(
    'https://hf-mirror.com/csukuangfj2/sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25/resolve/main',
    'https://huggingface.co/csukuangfj2/sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25/resolve/main'
  )
)

$ErrorActionPreference = 'Stop'
$files = @(
  @{ Path = 'conv_frontend.onnx'; Size = 44148281; Sha256 = 'd22dc4423e0940e49884e903d2ea2f7e5567c14fc1aed97e4e26d6b8f208ef9e' },
  @{ Path = 'encoder.int8.onnx'; Size = 182491662; Sha256 = '60748d3e6744a57c9c91e1b17424a6c2990567e8adceb0783940c03ed98fa9d9' },
  @{ Path = 'decoder.int8.onnx'; Size = 755914231; Sha256 = '4f6885be5959ae26af3089d38ee7972c5fafbeeb1cf8d5e76eab6d8b61ca5771' },
  @{ Path = 'tokenizer\merges.txt'; Size = 1671853; Sha256 = '8831e4f1a044471340f7c0a83d7bd71306a5b867e95fd870f74d0c5308a904d5' },
  @{ Path = 'tokenizer\tokenizer_config.json'; Size = 12487; Sha256 = '4942d005604266809309cabc9f4e9cb89ce855d59b14681fdc0e1cc62ea26c4c' },
  @{ Path = 'tokenizer\vocab.json'; Size = 2776833; Sha256 = 'ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910' }
)

if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
  throw 'curl.exe is required (included with Windows 11).'
}

New-Item -ItemType Directory -Force -Path $ModelDir | Out-Null
$ModelDir = (Resolve-Path -LiteralPath $ModelDir).Path

foreach ($file in $files) {
  $relative = $file.Path -replace '\\', '/'
  $target = Join-Path $ModelDir $file.Path
  $parent = Split-Path -Parent $target
  if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }

  if (Test-Path -LiteralPath $target) {
    $existing = Get-Item -LiteralPath $target
    if ($existing.Length -eq $file.Size) {
      $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $target).Hash.ToLowerInvariant()
      if ($hash -eq $file.Sha256) {
        Write-Host "exists  $relative"
        continue
      }
    }
    Remove-Item -LiteralPath $target -Force
  }

  $downloaded = $false
  foreach ($source in $Sources) {
    $url = "$($source.TrimEnd('/'))/$relative"
    Write-Host "download $relative"
    & curl.exe -4 -L --fail --retry 5 --retry-all-errors --connect-timeout 20 --max-time 1800 `
      --silent --show-error -o $target $url
    if ($LASTEXITCODE -ne 0) {
      Write-Warning "download failed from $url"
      continue
    }
    $actual = Get-Item -LiteralPath $target
    if ($actual.Length -ne $file.Size) {
      Write-Warning "size mismatch for $relative ($($actual.Length) != $($file.Size))"
      Remove-Item -LiteralPath $target -Force
      continue
    }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $target).Hash.ToLowerInvariant()
    if ($hash -ne $file.Sha256) {
      Write-Warning "sha256 mismatch for $relative"
      Remove-Item -LiteralPath $target -Force
      continue
    }
    Write-Host "verified $relative"
    $downloaded = $true
    break
  }
  if (-not $downloaded) {
    throw "Could not download and verify $relative. Check the network or ask the user to provide the files."
  }
}

Write-Host "Qwen3-ASR 0.6B INT8 model is ready at $ModelDir"
