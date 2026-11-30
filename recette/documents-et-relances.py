from playwright.sync_api import sync_playwright,expect
from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import subprocess
import os
with sync_playwright() as pw, TemporaryDirectory() as tmp:
 out=Path(tmp)
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True);p.set_default_timeout(7000);errors=[];p.on('pageerror',lambda ex:errors.append(str(ex)));p.goto('http://127.0.0.1:3210');expect(p.locator('.thumb-paper canvas[data-rendered=true]')).to_have_count(3)
 btn=lambda s:p.get_by_role('button',name=s,exact=True)
 def nav(s):p.locator('nav').get_by_role('button',name=s,exact=s!='Relances').click()
 def pdf(name):
  expect(p.locator('.pdf-stage canvas[data-rendered=true]')).to_be_visible()
  with p.expect_download() as got:btn('Télécharger').click()
  file=out/name;got.value.save_as(file);return subprocess.check_output(['pdftotext','-layout',str(file),'-'],text=True)
 def close():p.locator('dialog[open]').last.get_by_role('button',name='Fermer',exact=True).click()
 # Preview the actual, downloadable three documents from the gallery.
 for style,name in [('devis','exemple-devis.pdf'),('facture','exemple-facture.pdf'),('report','exemple-rapport.pdf')]:
  p.locator('.doc-tile.'+style).click();content=pdf(name)
  if style=='devis':assert all(x in content for x in ['Matériaux','Frais annexes','1 613,70','Main-d’œuvre']),content
  if style=='report':assert 'Avant' in content and 'Après' in content
  close()
 p.screenshot(path=str(out/'apercu-atelier.png'))
 # Track a partially paid invoice. A future scheduled item leaves the due queue.
 nav('Relances');row=p.locator('.task').filter(has_text='EX-FACT-0037');row.get_by_role('button',name='Relancer').click()
 expect(p.get_by_label('Message à transmettre')).to_contain_text('154,60')
 p.get_by_label('Canal',exact=True).select_option('SMS');sms=p.get_by_role('link',name='Préparer le SMS').get_attribute('href');assert sms.startswith('sms:') and 'body=' in sms
 p.get_by_label('Message à transmettre').fill('Bonjour, le solde de votre facture est de 154,60 €. Merci.');btn('Marquer comme envoyé').click()
 expect(row).to_have_count(0);btn('À venir').click();row.get_by_role('button',name='Relancer').click();p.get_by_text('Historique',exact=True).wait_for();close()
 btn('À relancer').click();row=p.locator('.task').filter(has_text='D-').first;row.get_by_role('button',name='Relancer').click();p.get_by_label('Date de la prochaine relance').fill('2030-02-18');btn('Planifier').click();expect(p.get_by_text('Aucune relance dans cette liste.')).to_be_visible()
 # New quote with three typed lines, optional IBAN, non-persisting preview and a multipage long draft.
 nav('Chantiers');p.get_by_role('button',name='La maison des Tilleuls',exact=False).click();btn('Devis et factures').click();btn('Nouveau devis').click()
 for name,item,price in [('Ajouter de la main-d’œuvre','Recherche de fuite',65),('Ajouter un matériau','Tuile de remplacement',7),('Ajouter un frais annexe','Évacuation',25)]:
  btn(name).click();group=p.locator('.trade-group').filter(has=p.get_by_role('button',name=name));group.get_by_label('Désignation').fill(item);group.get_by_label('Prix HT (€)').fill(str(price))
 p.get_by_label('TVA du document').select_option('10');p.get_by_label('Conditions de paiement').fill('À réception.');p.get_by_label('Afficher sur le PDF').check()
 p.get_by_label('IBAN du document').fill('FR7630006000011234567890189');p.get_by_label('BIC du document').fill('AGRIFRPP');p.get_by_label('Précisions sur les travaux').fill('\n'.join('Observation '+str(i)+' relative au chiffrage.' for i in range(100)))
 btn('Aperçu du PDF').click();expect(p.locator('.pdf-stage canvas[data-rendered=true]')).to_be_visible();btn('Page suivante').click();expect(p.locator('canvas[aria-label="Page 2"]')).to_be_visible();btn('Agrandir').click();expect(btn('Ajuster à la largeur')).to_be_visible()
 with p.expect_download() as dl:btn('Télécharger').click()
 test=Path(tmp)/'rib.pdf';dl.value.save_as(test);txt=subprocess.check_output(['pdftotext','-layout',str(test),'-'],text=True);assert 'FR76 3000 6000 0112 3456 7890 189' in txt and 'AGRIFRPP' in txt,txt[:3600]
 close();p.get_by_label('Afficher sur le PDF').uncheck();btn('Aperçu du PDF').click();expect(p.locator('.pdf-stage canvas[data-rendered=true]')).to_be_visible()
 with p.expect_download() as dl:btn('Télécharger').click()
 dl.value.save_as(test);assert 'FR76' not in subprocess.check_output(['pdftotext',str(test),'-'],text=True);close();btn('Enregistrer le brouillon').click()
 # Aftercare sheet, included in a ZIP on request. Opening an email does not mark a request as sent.
 btn('Rapports et pièces').click();p.locator('.row').filter(has_text='Fin de travaux').click();p.get_by_label('Joindre le feuillet avis et recommandations au ZIP').check()
 btn('Aperçu du feuillet client').click();txt=pdf('exemple-feuillet-client.pdf');assert 'Comment se sont passés les travaux' in txt and 'Enregistrer le contact' in txt;close()
 p.get_by_label('Joindre des annexes').set_input_files(str(out/'exemple-devis.pdf'));btn('exemple-devis.pdf').click();expect(p.locator('.pdf-stage canvas[data-rendered=true]')).to_be_visible();close()
 with p.expect_download() as dl:btn('Exporter le dossier ZIP').click()
 z=Path(tmp)/'remise.zip';dl.value.save_as(z);names=ZipFile(z).namelist();assert 'Rapport/Apres-votre-chantier.pdf' in names and any(n.startswith('Annexes/') for n in names)
 btn('Marquer comme remis au client').click();btn('Préparer la demande d’avis').click();assert 'mailto:' in p.get_by_role('link',name='Préparer l’e-mail').get_attribute('href');btn('Marquer comme envoyé').click();btn('Préparer la recommandation').click();expect(p.get_by_label('Message à transmettre')).to_contain_text('21 rue des Meuniers');btn('Marquer comme envoyé').click();expect(p.get_by_text('Dernière demande le',exact=False)).to_have_count(2);close()
 assert not errors,errors;print('OK trois aperçus, trois catégories, RIB au choix, PDF multipage, rappels datés, historique, avis et recommandation, annexe et ZIP.')
