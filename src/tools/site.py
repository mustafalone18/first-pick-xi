"""Build the website copy of the game into the GitHub repo. Usage: site.py [database-url]"""
import sys,shutil,os
OUT=os.environ.get('FPX_OUT','/home/claude/first-pick-xi')
B='https://mustafalone18.github.io/first-pick-xi/'
h=open('/home/claude/dist/index.html').read()
a='<link rel="artifact-thumbnail" href="thumb.png">'
assert a in h
board=sys.argv[1].rstrip('/') if len(sys.argv)>1 else ''
h=h.replace(a,f'''<meta name="description" content="Draft a cricket XI from real career records, then play a simulated season. Challenge your friends on the same draft.">
<meta property="og:title" content="First Pick XI">
<meta property="og:description" content="Draft a cricket XI from real career records, then play the season. Can you beat your friends on the same draft?">
<meta property="og:image" content="{B}thumb.png">
<meta property="og:url" content="{B}">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<link rel="apple-touch-icon" href="icon.png">
<link rel="icon" href="icon.png">
<meta name="apple-mobile-web-app-title" content="First Pick XI">
<meta name="theme-color" content="#2f7f3c">'''+(f'\n<script>window.FPX_BOARD={board!r}</script>' if board else ''))
open(OUT+'/index.html','w').write(h)
if os.path.exists('/home/claude/dist/thumb.png'):shutil.copy('/home/claude/dist/thumb.png',OUT+'/thumb.png')
print('site built',len(h),'board:',board or 'off')
