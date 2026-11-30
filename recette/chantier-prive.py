import os,secrets,tempfile,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import urllib.request,urllib.error
from zipfile import ZipFile

BASE='http://127.0.0.1:3212';TOKEN=secrets.token_urlsafe(32);PASS='une phrase de test privée'
work=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
 server=subprocess.Popen(['node','server.mjs'],cwd=work,env={**os.environ,'OLIMP_DATA_DIR':tmp,'OLIMP_SYNC_TOKEN':TOKEN,'PORT':'3212'})
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
   errors=[]
   def profile(width=1320):
    c=b.new_context(viewport={'width':width,'height':900},accept_downloads=True);p=c.new_page();p.set_default_timeout(6500);p.on('pageerror',lambda e:errors.append(str(e)));p.goto(BASE);return c,p
   def btn(p,s):return p.get_by_role('button',name=s,exact=True)
   def label(p,s):return p.get_by_label(s,exact=True)
   def page(p,s):
    if p.locator('.navmobile').is_visible():p.locator('.navmobile').click()
    p.locator('nav').get_by_role('button',name=s,exact=s!='Chantiers').click()
   def gate(p,mode):
    btn(p,'Ouvrir mon atelier privé').click();label(p,'Accès').select_option(mode);label(p,'Phrase de passe').fill(PASS)
   def sync(p):
    page(p,'Réglages');label(p,'Clé de liaison du serveur').fill(TOKEN);btn(p,'Synchroniser maintenant').click();expect(p.get_by_text('Synchronisation terminée.',exact=True)).to_be_visible()
   c1,p=profile();gate(p,'create');label(p,'Confirmer la phrase de passe').fill(PASS);btn(p,'Créer mon atelier').click()
   btn(p,'Nouveau chantier').click();label(p,'Nom du chantier').fill('Noue du garage')
   btn(p,'Dicter').click();label(p,'Transcription').fill('Nom Louise Test, adresse 5 rue de la Testerie, code postal 42600, ville Montbrison');btn(p,'Reprendre la dictée').click()
   expect(label(p,'Nom du client')).to_have_value('Louise Test');label(p,'Adresse du chantier').fill('Montbrison, côté cour');btn(p,'Enregistrer le chantier').click()
   p.get_by_role('button',name='Préparer un devis',exact=False).click();btn(p,'Dicter').click();label(p,'Transcription').fill('Huit mètres de gouttière zinc et deux descentes');btn(p,'Reprendre la dictée').click()
   expect(label(p,'Quantité').first).to_have_value('8');expect(label(p,'Quantité').last).to_have_value('2')
   label(p,'Prix HT (€)').first.fill('25');label(p,'Prix HT (€)').last.fill('40');label(p,'Remise (%)').last.fill('10');label(p,'TVA du document').select_option('10');label(p,'Conditions de paiement').fill('Paiement à réception')
   p.get_by_text('Enregistrer comme modèle réutilisable').click();label(p,'Nom du modèle').fill('Gouttière du garage');btn(p,'Créer le modèle').click();expect(p.get_by_text('Modèle enregistré.')).to_be_visible()
   btn(p,'Marquer comme envoyé').click();btn(p,'Marquer accepté').click();btn(p,'Créer la facture').click();btn(p,'Enregistrer le brouillon').click()
   sync(p);expect(p.get_by_text('Version partagée 1',exact=False)).to_be_visible()
   c2,q=profile(390);gate(q,'remote');label(q,'Clé de liaison du serveur').fill(TOKEN);btn(q,'Relier cet appareil').click();expect(q.get_by_role('heading',name='Noue du garage')).to_be_visible()
   # Independent offline photo report and a paid invoice on the office workstation.
   q.evaluate('navigator.serviceWorker.ready.then(()=>true)');q.wait_for_function('navigator.serviceWorker.controller!==null');c2.set_offline(True);q.reload()
   label(q,'Phrase de passe').fill(PASS);btn(q,'Déverrouiller').click()
   btn(q,'Rédiger un rapport').click();label(q,'Constats sur place').fill('Trace humide au raccord de noue.');btn(q,'Ajouter une zone').click();label(q,'Zone du toit').fill('Noue côté rue');label(q,'Photo avant').set_input_files(str(work/'assets/05-demoussage-avant.webp'));expect(q.locator('.photo img')).to_have_count(1)
   label(q,'Photo après').set_input_files(str(work/'assets/05-demoussage-apres.webp'));expect(q.locator('.photo img')).to_have_count(2);label(q,'Joindre des annexes').set_input_files({'name':'mesures.txt','mimeType':'text/plain','buffer':b'Mesures test'});expect(q.get_by_text('mesures.txt',exact=True)).to_be_visible()
   btn(q,'Enregistrer le rapport').click();expect(q.locator('dialog')).to_have_count(0)
   page(p,'Documents');p.get_by_role('button',name='Facture · PROVISOIRE',exact=False).click();btn(p,'Émettre la facture').click();expect(p.get_by_text('Louise Test · F-0001')).to_be_visible();btn(p,'Fermer').click()
   c2.set_offline(False);sync(q);sync(p);page(p,'Documents');p.locator('button.row').filter(has_text='Diagnostic de fuite').click();expect(p.locator('.photo img')).to_have_count(2)
   with p.expect_download() as got:btn(p,'Exporter le dossier ZIP').click()
   zp=Path(tmp)/'preuve.zip';got.value.save_as(zp);assert len(ZipFile(zp).namelist())==4
   btn(p,'Fermer').click();page(p,'Réglages')
   with p.expect_download() as got:btn(p,'Exporter la sauvegarde chiffrée').click()
   fp=Path(tmp)/'archive.olimp';got.value.save_as(fp);assert 'Louise' not in fp.read_text()
   c3,r=profile();gate(r,'import');r.locator('input[type=file]').set_input_files(str(fp));btn(r,'Restaurer mon atelier').click();page(r,'Documents')
   r.locator('button.row').filter(has_text='Diagnostic de fuite').click();expect(r.locator('.photo img')).to_have_count(2);expect(r.get_by_text('mesures.txt')).to_be_visible();btn(r,'Fermer').click()
   r.get_by_role('button',name='Facture · F-0001',exact=False).click();expect(r.get_by_role('heading',name='Facture · Émise')).to_be_visible()
   btn(r,'Fermer').click();btn(r,'Verrouiller mon atelier').click();label(r,'Phrase de passe').fill('mauvaise phrase');btn(r,'Déverrouiller').click();expect(r.get_by_text('Mot de passe incorrect ou sauvegarde endommagée.')).to_be_visible()
   try:urllib.request.urlopen(BASE+'/api/coffre');raise AssertionError('unauthorized read')
   except urllib.error.HTTPError as e:assert e.code==401
   assert not errors,errors;print('OK accès, dictée interprétée, copie mobile, hors ligne, émission unique, fusion, photos, annexes et restauration.')
 finally:server.terminate();server.wait()
