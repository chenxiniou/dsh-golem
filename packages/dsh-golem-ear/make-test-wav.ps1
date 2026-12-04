Add-Type -AssemblyName System.Speech
$out = 'D:\DeepSeekHarness\golem-ear\test-hear.wav'
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$s.SetOutputToWaveFile($out, $fmt)
$s.Speak('你好，我是戈莱姆的耳朵。')
$s.Dispose()
Get-Item $out | Select-Object Name, Length | Format-List
