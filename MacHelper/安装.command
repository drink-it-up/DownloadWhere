#!/bin/zsh
set -eu
cd "${0:A:h}"
[[ -f ../ImageFolders/manifest.json ]] || { echo '缺少 ImageFolders'; exit 1; }
eid=$(printf %s "${PWD:h}/ImageFolders" | shasum -a 256 | cut -c1-32 | tr 0-9a-f a-p)
base="$HOME/Library/Application Support"
host="$base/ImageFolders/helper"
config="$base/Google/Chrome/NativeMessagingHosts/local.imagefolders.json"
mkdir -p "${host:h}" "${config:h}"
umask 077
/usr/bin/clang -fobjc-arc -O2 -framework Cocoa helper.m -o "$host.new"
mv -f "$host.new" "$host"
/usr/bin/python3 -c 'import json,sys
print(json.dumps(dict(name="local.imagefolders",description="ImageFolders",type="stdio",
    path=sys.argv[1],allowed_origins=["chrome-extension://"+sys.argv[2]+"/"])))' "$host" "$eid" > "$config.new"
mv -f "$config.new" "$config"
echo "已安装，请加载或刷新 ${PWD:h}/ImageFolders"
