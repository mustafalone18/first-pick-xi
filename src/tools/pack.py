import os
A='/home/claude/app/';R=lambda f:open(A+f).read()
h=R('index.html');js=lambda f:R(f).replace('</script','<\\/script')
h=h.replace('<link rel="stylesheet" href="app.css">','<style>\n'+R('app.css')+'</style>')
h=h.replace('<!--POOLS-->','\n'.join(f'<script type="application/json" id="pool-{k}">{R(f"data/{k}.json").replace("<",chr(92)+"u003c")}</script>' for k in('test','odi','t20i','ipl','odiw','t20iw','lg')))
h=h.replace('<!--POOLS-->','<!--POOLS-->') if False else h
h=h.replace('<script type="application/json" id="pool-test">','<script type="application/json" id="old4">'+R('data/old4.json').replace('<',chr(92)+'u003c')+'</script>\n<script type="application/json" id="pool-test">',1)
import subprocess
# written in modern JavaScript, served in syntax older iPhones understand (ES2017)
for f in('engine.js','app.js'):
    subprocess.run(['/home/claude/tools/node_modules/.bin/esbuild',A+f,'--target=es2017','--charset=utf8','--outfile=/tmp/es_'+f,'--log-level=warning'],check=True)
    h=h.replace(f'<script src="{f}"></script>','<script>\n'+open('/tmp/es_'+f).read().replace('</script','<\\/script')+'</script>')
os.makedirs('/home/claude/dist',exist_ok=True);open('/home/claude/dist/index.html','w').write(h);print(len(h))
