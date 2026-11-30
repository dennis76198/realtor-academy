import pathlib,sys
base=pathlib.Path(__file__).resolve().parent
src=base/'src'
css=(src/'style.css').read_text(encoding='utf-8')
js='\n'.join((src/f).read_text(encoding='utf-8') for f in ['db.js','sync.js','core.js','ui.js','cases.js','reports.js','shifts.js','courses.js','admin.js','hr.js','export.js','main.js'])
assert '</script' not in js.lower()
html=f'''<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>未來仲介研究所-房仲實戰學院 學員系統</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@700;900&display=swap">
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js"></script>
<style>
{css}
</style>
</head>
<body>
<div id="app"></div>
<div id="stage" aria-hidden="true"></div>
<script>
(() => {{
{js}
}})();
</script>
</body>
</html>
'''
# 兩份同樣的內容：
#   學員系統.html — 本機雙擊用，檔名看得懂
#   index.html    — GitHub Pages 的入口，網址才不會帶一串編碼過的中文
for name in ('學員系統.html', 'index.html'):
    (base/name).write_text(html, encoding='utf-8')
print(len(html)//1024,'KB ×2')
