# Golems

> 涓€涓韩浣擄紝鍏釜鍙浛鎹㈠櫒瀹橈細瑙嗚銆佸惉瑙夈€佽鐭ャ€佽瑷€銆佽鍔ㄣ€佸弽鎬濄€?
Golems 鏄?DeepSeek Harness 鐨勭被浜洪棴鐜櫤鑳戒綋鎻掍欢濂椾欢銆傛牳蹇冨彧璐熻矗浜嬩欢鎬荤嚎銆佸洖鍚堥┍鍔ㄣ€佸櫒瀹樻敞鍐岃〃鍜岃缃〉锛涜兘鍔涚敱鍏釜鍙浛鎹㈠櫒瀹樻彁渚涖€?
## 鍖?
| 鍖?| 浣滅敤 |
|---|---|
| [`dsh-golem`](packages/dsh-golem) | 鏍稿績锛氳韩浣撴瀯鎴愩€佷簨浠舵€荤嚎銆佸櫒瀹樺崗鍟嗐€佽缃〉 |
| [`dsh-golem-vision`](packages/dsh-golem-vision) | 瑙嗚锛氬墠鍙扮獥鍙?+ 鎸夐渶鎴浘 |
| [`dsh-golem-ear`](packages/dsh-golem-ear) | 鍚锛氶害鍏嬮銆乂AD銆佹湰鍦?妗屽疇璇嗗埆銆佸０绾?|
| [`dsh-golem-cognition`](packages/dsh-golem-cognition) | 璁ょ煡锛氳蹇嗐€佺粡楠屻€佹儏缁€佺儹璇嶃€佽鍔ㄨ鍒?|
| [`dsh-golem-language`](packages/dsh-golem-language) | 璇█锛氭妸鍥炲鍚堟垚璇煶骞舵帓闃熸挱鏀?|
| [`dsh-golem-action`](packages/dsh-golem-action) | 琛屽姩锛氱綉椤?搴旂敤/娑堟伅/闊充箰/鎴浘 |
| [`dsh-golem-reflection`](packages/dsh-golem-reflection) | 鍙嶆€濓細瑙傚療缁撴灉锛屽啓缁忛獙銆佽皟鏁寸姸鎬?|

## 瀹夎

鍏堝畨瑁呮牳蹇冿紝鍐嶅畨瑁呴渶瑕佺殑鍣ㄥ畼锛?
```powershell
dsh plugin --profile desktop add dsh-golem@0.3.3
dsh plugin --profile desktop add dsh-golem-vision@0.1.1
dsh plugin --profile desktop add dsh-golem-ear@0.1.1
dsh plugin --profile desktop add dsh-golem-cognition@0.2.1
dsh plugin --profile desktop add dsh-golem-language@0.1.1
dsh plugin --profile desktop add dsh-golem-action@0.1.1
dsh plugin --profile desktop add dsh-golem-reflection@0.1.1
```

涔熷彲浠ヤ粠鏈湴鐩綍瀹夎锛?
```powershell
dsh plugin --profile desktop add .\packages\dsh-golem
dsh plugin --profile desktop add .\packages\dsh-golem-cognition
```

瀹夎鍚庨噸鍚?DSH锛屽湪璁剧疆閲屾墦寮€ **Golems**銆?
## 蹇€熶娇鐢?
1. 纭鍏釜鍣ㄥ畼閮藉湪绾裤€?2. 鎵撳紑鍚锛屽厑璁搁害鍏嬮銆?3. 瀵逛竷涓冭涓€鍙ョ煭璇濓紝渚嬪鈥滃湪鍚椻€濄€?4. 闇€瑕佽鍔ㄦ椂璇粹€滄墦寮€ B 绔欌€濃€滄斁棣栨瓕锛屽懆鏉颁鸡鐨勬櫞澶┾€濄€?
## 鏂囨。

- [搴旂敤涓庡櫒瀹樺紑鍙戞墜鍐宂(APPLICATION.md)
- [鍣ㄥ畼濂戠害](packages/dsh-golem/ORGANS.md)
- [鍙戝竷璇存槑](PUBLISHING.md)

## 璁捐鍘熷垯

- **鑴戝嵆浜?*锛氳蹇嗐€佺粡楠屻€佺儹璇嶅睘浜庤鐭ワ紱鎹㈣剳 = 鎹汉銆?- **鍣ㄥ畼鍙墽琛?+ 鍙嶉**锛氳涓嶈閲嶈瘯銆佹€庝箞鐞嗚В锛岀敱璁ょ煡鍐冲畾銆?- **澶辫触蹇呴』璇村嚭鏉?*锛氫笉璋庢姤鎴愬姛銆?- **鍘熷杈撳叆淇濈暀**锛氳€虫湹鐨勫師濮嬭浆鍐欍€佽鍔ㄧ殑鍘熷鍙傛暟閮藉彲杩芥函銆?
## 寮€鍙?
```powershell
git clone https://github.com/chenxiniou/dsh-golem.git
cd dsh-golem
```

姣忎釜鍖呴兘鍦?`packages/` 涓嬶紝鐙珛 `package.json` 鍜?`cordis.patch.yml`銆? 
鏂板鍣ㄥ畼璇峰弬鑰?[APPLICATION.md](APPLICATION.md) 绗?5 鑺傘€?
## License

MIT
