from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import os,subprocess
root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','server.mjs'],cwd=root,env={**os.environ,'PORT':'3223'})
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page(viewport={'width':390,'height':844});p.set_default_timeout(6000)
  p.add_init_script("""window.SpeechRecognition=class{start(){window.activeMic=this}stop(){this.onend?.()}abort(){}};
   Object.defineProperty(window,'speechSynthesis',{value:{speak(u){window.lastSpeech=u.text;setTimeout(()=>u.onend?.(),0)},cancel(){}}});
   window.sayInTest=t=>{const m=window.activeMic;window.activeMic=null;m.onresult({results:[[{transcript:t}]]});m.onend();};""")
  p.goto('http://127.0.0.1:3223');btn=lambda s:p.get_by_role('button',name=s,exact=True)
  btn('Commande vocale').click();btn('Activer le micro').click();p.evaluate("sayInTest('Ajoute une note mousses versant nord puis programme une visite demain')");p.wait_for_function('window.activeMic && window.lastSpeech.includes("chantier")')
  p.evaluate("sayInTest('un')");p.wait_for_function('window.activeMic && window.lastSpeech.includes("valider")');p.evaluate("sayInTest('valider')");expect(p.get_by_text('mousses versant nord',exact=False)).to_be_visible();expect(p.get_by_role('heading',name='La maison des Tilleuls')).to_be_visible()
  btn('Dicter sur le chantier').click();p.wait_for_function('window.activeMic');p.evaluate("sayInTest('prépare un devis de huit mètres de gouttière à 25 euros')");p.wait_for_function('window.activeMic && window.lastSpeech.includes("25,00")');p.evaluate("sayInTest('annuler')");expect(p.locator('dialog[open]')).to_have_count(0)
  print('OK commande composée, choix du chantier par la voix, relecture, validation et annulation. Reconnaissance et synthèse simulées pour ce test.')
finally:server.terminate();server.wait()
