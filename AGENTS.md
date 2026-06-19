# BLE 环境控制器 — 项目说明

## 项目简介

这是一个基于 **Web Bluetooth API** 的 BLE（低功耗蓝牙）环境控制器前端应用。
通过浏览器连接蓝牙设备（如 Arduino / ESP32），实现实时监控与控制。

## 核心技术栈

- **前端**：原生 HTML + CSS + JavaScript（纯前端，无框架依赖）
- **通信协议**：Web Bluetooth API（BLE GATT）
- **数据格式**：文本字符串（如 `TEMP:25`、`HUMI:50`、`FAN:1` / `FAN:0`）

## 功能一览

| 功能 | 说明 |
|------|------|
| 温度控制 | 显示当前温度，支持 +/- 微调，预设值 16°C / 22°C / 26°C / 30°C |
| 湿度控制 | 显示当前湿度，支持 +/- 微调，预设值 30% / 50% / 70% / 90% |
| 风扇控制 | 开关切换，运行时风扇图标旋转动画 |
| 蓝牙连接 | 扫描、连接、断开 BLE 设备，实时状态指示 |
| 配置面板 | 可自定义 BLE Service UUID 和 Characteristic UUID |
| 事件日志 | 记录发送/接收/错误信息，支持清空 |
| 断电保存 | UUID 配置自动保存至 localStorage |
| 浏览器兼容 | 不支持 Web Bluetooth 时显示遮罩提示 |

## BLE 通信细节

- **Service UUID**: `19B10000-E8F2-537E-4F6C-D104768A1214`
- **Temperature Characteristic UUID**: `19B10001-E8F2-537E-4F6C-D104768A1214`
- **Humidity Characteristic UUID**: `19B10002-E8F2-537E-4F6C-D104768A1214`
- **Fan Characteristic UUID**: `19B10003-E8F2-537E-4F6C-D104768A1214`
- 支持 Notify 特性，设备可主动推送状态更新

## 项目结构

```
D:\newtest\
├── index.html      # 页面结构（单页应用）
├── style.css       # 暗色主题样式，移动端优先
├── app.js          # 核心逻辑：BLE 连接、状态管理、UI 更新
├── AGENTS.md       # 项目说明与个人信息
└── .gitignore      # Git 忽略规则
```

## 项目人员

- **开发者**：Lee
- **擅长**：Python
