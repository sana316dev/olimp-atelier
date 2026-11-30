from pathlib import Path
import os,subprocess,tempfile
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
 server=subprocess.Popen(['node','server.mjs'],cwd=root,env={**os.environ,'PORT':'3221','OLIMP_DATA_DIR':tmp})
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);c=b.new_context(viewport={'width':390,'height':844});p=c.new_page();p.set_default_timeout(9000);p.goto('http://127.0.0.1:3221')
   btn=lambda t:p.get_by_role('button',name=t,exact=True)
   btn('Ouvrir mon atelier privé').click();p.get_by_label('Phrase de passe',exact=True).fill('atelier test sur chantier');p.get_by_label('Confirmer la phrase de passe').fill('atelier test sur chantier');btn('Créer mon atelier').click()
   btn('Nouveau chantier').click();p.get_by_label('Nom du chantier').fill('Chantier photo');p.get_by_label('Nom du client').fill('Client test');p.get_by_label('Adresse du chantier').fill('Montbrison');btn('Enregistrer le chantier').click()
   btn('Photos').click();btn('Ajouter des photos').click();p.get_by_label('Choisir des photos').set_input_files(str(root/'assets/05-demoussage-avant.webp'));btn('Classer dans le chantier').click();expect(p.locator('.job-gallery img')).to_have_count(1)
   btn('Rapports et pièces').click();btn('Nouveau rapport').click();btn('Ajouter une zone').click();btn('Choisir dans les photos du chantier').click();p.locator('.job-gallery input').check();btn('Ajouter les photos à la zone').click();expect(p.locator('.photo img')).to_have_count(1)
   with p.expect_download() as got:btn('Exporter le dossier ZIP').click()
   from zipfile import ZipFile
   output=Path(tmp)/'rapport.zip';got.value.save_as(output);assert any(n.startswith('Photos/') for n in ZipFile(output).namelist())
   btn('Enregistrer le rapport').click()
   p.wait_for_function('navigator.serviceWorker.controller!==null');p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
   from base64 import b64encode
   b64=b64encode((root/'assets/05-demoussage-apres.webp').read_bytes()).decode()
   c.set_offline(True)
   with p.expect_navigation():p.evaluate("""b64=>{const form=document.createElement('form');form.method='POST';form.action='/recevoir-photos';form.enctype='multipart/form-data';const input=document.createElement('input');input.type='file';input.name='photos';const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],'apres.webp',{type:'image/webp'}));input.files=dt.files;form.append(input);document.body.append(form);form.submit();}""",b64)
   url=p.url
   assert 'photos-partagees=' in url,url
   p.get_by_label('Phrase de passe',exact=True).fill('atelier test sur chantier');btn('Déverrouiller').click()
   expect(p.get_by_role('dialog',name='Classer les photos partagées')).to_be_visible();btn('Classer dans le chantier').click();expect(p.locator('.job-gallery img')).to_have_count(2)
   p.goto(url);p.get_by_label('Phrase de passe',exact=True).fill('atelier test sur chantier');btn('Déverrouiller').click();expect(p.get_by_role('heading',name='Mon atelier')).to_be_visible();expect(p.get_by_role('dialog',name='Classer les photos partagées')).to_have_count(0)
   print('OK galerie, réutilisation dans le rapport, partage POST chiffré hors ligne, verrouillage, choix du dossier et absence de doublon.')
 finally:server.terminate();server.wait()
