# 鍙戝竷璇存槑

## 鐗堟湰

```
dsh-golem              0.3.3
dsh-golem-action       0.1.1
dsh-golem-cognition    0.2.1
dsh-golem-ear          0.1.1
dsh-golem-language     0.1.1
dsh-golem-reflection   0.1.1
dsh-golem-vision       0.1.1
```

## 鍙戝竷鍒?npm

姣忎釜鍖呴兘蹇呴』鍗曠嫭鍙戝竷銆傚缓璁厛鐧诲綍锛?
```powershell
npm login
npm whoami
```

鐒跺悗鎸夐『搴忥細

```powershell
cd packages\dsh-golem
npm publish --access public

cd ..\dsh-golem-action
npm publish --access public

cd ..\dsh-golem-cognition
npm publish --access public

cd ..\dsh-golem-ear
npm publish --access public

cd ..\dsh-golem-language
npm publish --access public

cd ..\dsh-golem-reflection
npm publish --access public

cd ..\dsh-golem-vision
npm publish --access public
```

### npm 2FA / token 娉ㄦ剰

npm 鐜板湪瑕佹眰鍙戝竷鏃舵彁渚?2FA锛屾垨鑰呬娇鐢?**甯?Bypass 2FA 鐨?Granular Access Token**銆?
Granular token 鐨勬潈闄愯閫夛細

```
Read and write (publish and stage)
```

涓嶈閫夛細

```
Read and write (stage only)
```

stage-only token 鍙兘 `npm stage publish`锛屼箣鍚庤繕闇€瑕佷汉宸ュ鎵癸紝涓嶈兘鐩存帴鍙戝竷銆?
## GitHub

浠撳簱锛?
```
https://github.com/chenxiniou/dsh-golem
```

闇€瑕侊細

1. 浠撳簱 About 娣诲姞 topic锛?
```
dsh-plugin
```

2. README 鍐欏畨瑁呭懡浠?3. 鎵?tag锛?
```powershell
git tag v0.3.3
git push origin v0.3.3
```

4. 鍒涘缓 Release

## 鎻愪氦甯傚満

npm 鍜?GitHub 灏辩华鍚庯細

1. 绛夊競鍦烘寜 `dsh-plugin` topic 鍚屾锛?2. 鍚?Open Plugin Market / awesome-dsh-plugin 鎻愪氦鏀跺綍锛?3. 鍑嗗涓€鍙ヨ瘽绠€浠嬨€佸垎绫汇€佹埅鍥惧拰瀹夎鍛戒护銆?
## 鏈湴鎵撳寘妫€鏌?
```powershell
cd packages\dsh-golem
npm pack --dry-run
```

纭涓嶄細鎶婁互涓嬪唴瀹规墦杩涘幓锛?
```
node_modules/
.venv/
models/
*.log
鐢ㄦ埛閰嶇疆
```

## 娉ㄦ剰浜嬮」

- `dsh-golem-ear` 鐨?Python sidecar 杩愯鏃朵緷璧栧湪 `%DSH_HOME%/golem-ear/.venv`锛屼笉闅?npm 鍖呭彂甯冦€?- 鏈湴璇煶妯″瀷涓嶉殢鍖呭彂甯冿紝棣栨鐢?DSH 璇煶杈撳叆鍖呭噯澶囥€?- 琛屽姩鍣ㄥ畼涓嶅啀鍐欐鏈満娴忚鍣?璞嗗寘璺緞锛涚敤鎴锋寜鑷繁鐨勬満鍣ㄩ厤缃€?