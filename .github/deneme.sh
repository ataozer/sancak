#!/bin/bash
# Sanal telefonda Sancak'ı kurar, açar, 25 sn bekler; kurulum/çökme kaydı ve ekran görüntüsünü deneme/ altına yazar.
mkdir -p deneme
APK=$(find cikti -name '*.apk' | head -1); echo "APK: $APK"
adb install -r "$APK" > deneme/kurulum.txt 2>&1; cat deneme/kurulum.txt
adb logcat -c
adb shell monkey -p com.sancakoyun.app -c android.intent.category.LAUNCHER 1
sleep 25
P=$(adb shell pidof com.sancakoyun.app); echo "pid: ${P:-YOK (çöktü)}" > deneme/pid.txt; cat deneme/pid.txt
adb exec-out screencap -p > deneme/ekran.png
adb logcat -d -v time > deneme/logcat.txt
grep -A40 "FATAL EXCEPTION" deneme/logcat.txt | head -80 > deneme/cokme.txt
grep -E "AndroidRuntime|Capacitor|chromium|Ads" deneme/logcat.txt | tail -150 > deneme/ozet.txt
cat deneme/cokme.txt
exit 0
