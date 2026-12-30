"""Subset the licensed typefaces used by the game. Run after adding Chinese display copy."""
from fontTools import subset
from pathlib import Path
root = Path(__file__).resolve().parents[1]
copy = ''.join(i.read_text('utf-8') for i in (root/'src').rglob('*.ts'))
copy += "荒野迁徙万物图鉴野渡非洲大迁徙开始迁徙野渡手记栖息地远行之路栖息地冰雪远征深蓝洄游天空之路生命纪元通关继续重新出发草原旱季跨越边境设置音乐"
for font,weight,name,chars in [('ma-shan-zheng','400','brush','野渡'),('noto-serif-sc','700','display',copy)]:
    src=root/'node_modules'/'@fontsource'/font/'files'/f'{font}-chinese-simplified-{weight}-normal.woff2'
    subset.main([str(src), '--flavor=woff2', '--text='+''.join(sorted(set(c for c in chars if ord(c)>255))), '--output-file='+str(root/'public'/'fonts'/(name+'.woff2'))])
