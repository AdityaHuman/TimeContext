<p align="center">
  <img src="icons/icon128.png" alt="TimeContext Logo" width="128" height="128">
</p>

# TimeContext

Shows the exact upload date and time on every YouTube video and Shorts page, down to the minute.

## Features

- Displays precise upload date and time for YouTube videos
- Works on both regular videos and Shorts
- Lightweight and unobtrusive

## Installation

1. Download the extension from the [Chrome Web Store](#) or load it unpacked:
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the `TimeContext` folder

## Usage

Once installed, navigate to any YouTube video or Shorts page. The upload date and time will automatically appear on the page.

## Files

```
TimeContext/
├── content/
│   ├── api.js       # YouTube API interactions
│   ├── main.js      # Entry point
│   ├── observer.js   # DOM mutation observer
│   ├── ui.js        # UI rendering
│   └── utils.js     # Utility functions
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── styles/
│   └── style.css
├── manifest.json
└── README.md
```

## License

[MIT](LICENSE)
