{
  "schema": 1,
  "version": "0.3.1710",
  "publishedAt": "2026-12-07T03:33:52.596Z",
  "notes": [
    "修复安装包下载卡在 0% 或停在某个进度的问题。连接停滞超时后会结束当前请求并重试。",
    "已经下载的数据仍可用于续传，安装前会校验完整安装包。"
  ],
  "platforms": {
    "win32-x64": {
      "url": "https://github.com/luocheng526/yunyingbu/releases/download/desktop-v0.3.1710/ZhenxuanFuture-0.3.1710-win-x64.exe",
      "size": 159639933,
      "sha256": "be47cfe34b840642c49bfdb68de5b4fea7020aebeb8e5f70dcc0602db031a257",
      "blockMap": {
        "size": 166967,
        "sha256": "95c77c67c7baf00060ca29657dc997f48fe619f1f903091611342e0f6ba98b3a"
      }
    },
    "win32-x64-setup": {
      "url": "https://github.com/luocheng526/yunyingbu/releases/download/desktop-v0.3.1710/ZhenxuanFuture-Setup-0.3.1710-win-x64.exe",
      "size": 132267379,
      "sha256": "0be06d5521554682c421e791d48fc0f0d05931307623e8dcb593a7cb2fc5486a",
      "blockMap": {
        "size": 139543,
        "sha256": "eeb4a372c5acfd3840ef2b82c8c9b9d5244c3cf51d5699b8aa2c6a702b68c2ec"
      }
    }
  }
}
