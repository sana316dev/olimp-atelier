from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import os,tempfile
out=Path(tempfile.mkdtemp(prefix="recette-olimp-"))
import xml.etree.ElementTree as ET
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page();p.goto('http://127.0.0.1:3210');p.set_default_timeout(5000)
 button=lambda t:p.get_by_role('button',name=t,exact=True)
 def quote():
  p.get_by_role('button',name='Devis · D-',exact=False).click();expect(p.get_by_role('heading',name='Devis · Accepté')).to_be_visible()
 button('Ouvrir le chantier').click();button('Devis et factures').click();quote()
 p.get_by_text('Facturer un acompte',exact=True).click();p.get_by_label('Acompte à facturer HT (€)').fill('300');button('Créer la facture d’acompte').click()
 button('Émettre la facture').click();expect(p.get_by_role('heading',name='Facture d’acompte · Émise')).to_be_visible()
 p.get_by_label('Montant reçu (€)').fill('330');button('Enregistrer le règlement').click();expect(p.get_by_role('heading',name='Facture d’acompte · Réglée')).to_be_visible();button('Fermer').click();quote()
 button('Créer la facture de solde').click();expect(p.locator('.totals')).to_contain_text('1 283,70');button('Émettre la facture').click();expect(p.get_by_role('heading',name='Facture de solde · Émise')).to_be_visible()
 button('Préparer un avoir intégral').click();button('Émettre l’avoir').click();expect(p.get_by_role('heading',name='Avoir · Émis')).to_be_visible()
 with p.expect_download() as result:button('Exporter le XML').click()
 result.value.save_as(out/'avoir.xml');root=ET.parse(out/'avoir.xml');text=Path(out/'avoir.xml').read_text();assert '381</ram:TypeCode>' in text and 'EXEMPLE-F-0002</ram:IssuerAssignedID>' in text
 with p.expect_download() as result:button('Télécharger le PDF').click()
 result.value.save_as(out/'avoir.pdf')
 print('OK facture acompte, règlement, déduction sur solde, avoir intégral et référence XML')
