# 《野渡》美术与声音

封面横屏时左侧留给书法字和起程按钮，右侧动物朝行进方向展开。竖屏保留主角头部与日光，下方留给触控。实机延续原画的色块、暖色轮廓光、雾与物种剪影。

## 实机画面

动物、植被、地形和浅滩实时渲染。草原用金草衬出雨幕，冰原用冷蓝积雪衬出鹿角暖光。海底光束照亮珊瑚与鱼群，天空风道穿过云层，史前火山与冷水带用红青区分。暴风到来前云色渐变，猎手附近会有惊鸟或散鱼。夜间可见星光、萤火或海中微光。

## 五章原画

五幅无字插画由 ImageGen 生成。下表保留完整提示词和发行用 WebP。小游戏构建时另行转码。

| 篇章 | 发布素材 | 完整提示词 | 画面锚点 |
| --- | --- | --- | --- |
| 非洲大迁徙 | [savanna.webp](../public/art/savanna.webp) | [savanna.txt](savanna.txt) | 角马、金草、夕阳 |
| 冰雪远征 | [tundra.webp](../public/art/tundra.webp) | [tundra.txt](tundra.txt) | 驯鹿、霜林、极光 |
| 深蓝洄游 | [ocean.webp](../public/art/ocean.webp) | [ocean.txt](ocean.txt) | 水面光束、珊瑚、洄游群 |
| 天空之路 | [sky.webp](../public/art/sky.webp) | [sky.txt](sky.txt) | 鸟阵、山峰、云海 |
| 生命纪元 | [ancient.webp](../public/art/ancient.webp) | [ancient.txt](ancient.txt) | 三角龙、蕨林、火山 |

## 美术约束

- 用 [Shape](../src/view/shape.ts) 的截面、锥台、叶片和多面体组合模型，鼻端朝局部正 Z，精简时优先保留剪影。[陆生与鸟类](../src/view/animals.ts)、[海洋](../src/view/marine.ts) 和[史前](../src/view/prehistoric.ts) 共用部位标记，迁徙、图鉴、领队照和栖息地共用模型。
- [亲子动作](../src/view/family.ts) 按体型调整安抚、重逢与抵达时的姿态和距离。用侧面摄影核对头部、腿、尾、鳍、翼与投影。
- 各章配色在 `src/data`。金色指领队与行动，青色指补给与安全通道，红色指威胁，白圈指同伴。配合文字和形状提示。
- 主标题用马善政，节标题用 Noto Serif SC，拉丁标题用 Cinzel，正文优先系统中文字体。改中文标题后运行 `python scripts/fonts.py` 更新子集。[字体许可](../public/fonts/) 与 [引擎许可](../public/third-party.txt) 随各版本交付。
- [标志源文件](../public/art/mark.svg)、[192 像素图标](../public/art/app-192.png)、[512 像素图标](../public/art/app-512.png) 和 [Windows 图标](../platforms/windows/wildbound.ico) 可随应用使用。

## 声音

原创配乐与环境底声由 Sound 生成，在本地调整响度、淡入淡出、循环与压缩。发行文件见[音频目录](../public/audio/)，运行时无需连接音频服务。

| 场景 | 文件 |
| --- | --- |
| 菜单、五章旅途与夜行 | `theme.mp3`、`walk-<章节 ID>.mp3`、`starlight.mp3` |
| 追击、过境、重逢与抵达 | `stalk.mp3`、`ford.mp3`、`nest.mp3`、`return.mp3` |
| 章节环境 | `savanna.mp3`、`tundra.mp3`、`ocean.mp3`、`sky.mp3`、`ancient.mp3` |
| 中文旁白 | `narrator.mp3` · [15 段字幕及起止索引](../src/data/narration.ts) |
| 陆上脚步、叫声与动作 | `hooves.mp3`、[fieldcalls.mp3](../public/audio/fieldcalls.mp3) |

中文旁白由 Sound 原创合成声音演绎，角色和生态情境均为游戏创作。声音素材在本地完成分段与混音，播放时自动降低配乐与环境声，关闭旁白后保留字幕。游戏随包提供压缩成品，不包含声音库凭据或声音设计工程。

[配乐逻辑](../src/core/score.ts) 随局势切换曲目，幼崽掉队时让出空间给呼声。脚步随速度与队伍规模变化。叫声与动作按[片段索引](../src/data/signatures.ts)播放，物种可共用音色并调整速度。

[网页与 Windows](../src/platform/audio.ts) 根据位置调整左右声像，部分短提示用程序合成。[微信与抖音小游戏](../platforms/mini/audio.ts) 在宿主模拟环境中可同时混合配乐、环境和动作音效，素材转为单声道，不区分左右。
