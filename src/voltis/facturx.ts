// Génération d'un fichier XML au format CII (Cross Industry Invoice), le
// format de données utilisé par Factur-X / la facturation électronique
// française (norme EN 16931).
//
// Objectif : préparer la structure de données pour l'obligation de
// facturation électronique (réception obligatoire au 01/09/2026, émission
// au 01/09/2027 pour les micro-entreprises). Ce fichier seul ne suffit pas
// à être conforme : la loi impose de transmettre les factures via une
// Plateforme de Dématérialisation Partenaire (PDP) immatriculée par l'État.
// Ce générateur produit un XML structuré selon le schéma CII afin que le
// branchement à une PDP, le moment venu, ne nécessite qu'un connecteur
// d'envoi — pas une refonte du modèle de données.
import type { Client, Facture, Settings } from "./types";
import {
  CODE_UNTDID_MODE_PAIEMENT,
  totalLigneHT,
  totauxDocument,
} from "./types";

function echapperXml(valeur: string): string {
  return valeur
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dateCII(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

const unites: Record<string, string> = {
  u: "C62",
  unité: "C62",
  forfait: "C62",
  ml: "MTR",
  m: "MTR",
  "m²": "MTK",
  m2: "MTK",
  h: "HUR",
  kg: "KGM",
  "m³": "MTQ",
};
function montant(valeur: number): string {
  return valeur.toFixed(2);
}

export function genererXmlFacturX(
  facture: Facture,
  client: Client | undefined,
  settings: Settings,
): string {
  const { entreprise, tva } = settings;
  const totaux = totauxDocument(
    facture.lignes,
    facture.tvaApplicable,
    facture.tauxTVA,
  );
  const categorieTVA = facture.tvaApplicable ? "S" : "E";
  const tauxTVA = facture.tvaApplicable ? facture.tauxTVA : 0;
  const codePaiement = CODE_UNTDID_MODE_PAIEMENT[facture.modePaiement];
  const resteAPayer = totaux.totalTTC - facture.acompteVerse;

  const lignesXml = facture.lignes
    .map(
      (ligne, index) => `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument>
        <ram:LineID>${index + 1}</ram:LineID>
      </ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct>
        <ram:Name>${echapperXml(ligne.designation)}</ram:Name>
      </ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice>
          <ram:ChargeAmount>${(ligne.prixUnitaireHT * (1 - ligne.remisePourcent / 100)).toFixed(6)}</ram:ChargeAmount>
        </ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery>
        <ram:BilledQuantity unitCode="${echapperXml(unites[ligne.unite.toLowerCase()] || "C62")}">${ligne.quantite}</ram:BilledQuantity>
      </ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax>
          <ram:TypeCode>VAT</ram:TypeCode>
          <ram:CategoryCode>${categorieTVA}</ram:CategoryCode>
          <ram:RateApplicablePercent>${tauxTVA}</ram:RateApplicablePercent>
        </ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation>
          <ram:LineTotalAmount>${montant(totalLigneHT(ligne))}</ram:LineTotalAmount>
        </ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`,
    )
    .join("");

  const partieVendeur = `
      <ram:SellerTradeParty>
        <ram:Name>${echapperXml(entreprise.nom)}</ram:Name>
        ${
          entreprise.siret
            ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${echapperXml(entreprise.siret.replace(/\s/g, "").slice(0, 9))}</ram:ID></ram:SpecifiedLegalOrganization>`
            : ""
        }
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${echapperXml(entreprise.codePostal)}</ram:PostcodeCode>
          <ram:LineOne>${echapperXml(entreprise.adresse)}</ram:LineOne>
          <ram:CityName>${echapperXml(entreprise.ville)}</ram:CityName>
          <ram:CountryID>FR</ram:CountryID>
        </ram:PostalTradeAddress>
      </ram:SellerTradeParty>`;

  const partieAcheteur = `
      <ram:BuyerTradeParty>
        <ram:Name>${echapperXml(client?.nom ?? "")}</ram:Name>
        ${
          client?.siret
            ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${echapperXml(client.siret)}</ram:ID></ram:SpecifiedLegalOrganization>`
            : ""
        }
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${echapperXml(client?.codePostal ?? "")}</ram:PostcodeCode>
          <ram:LineOne>${echapperXml(client?.adresse ?? "")}</ram:LineOne>
          <ram:CityName>${echapperXml(client?.ville ?? "")}</ram:CityName>
          <ram:CountryID>FR</ram:CountryID>
        </ram:PostalTradeAddress>
      </ram:BuyerTradeParty>`;

  const compteBancaire =
    facture.modePaiement === "virement" && entreprise.iban
      ? `
        <ram:PayeePartyCreditorFinancialAccount>
          <ram:IBANID>${echapperXml(entreprise.iban.replace(/\s/g, ""))}</ram:IBANID>
          ${entreprise.bic ? `<ram:ProprietaryID schemeID="BIC">${echapperXml(entreprise.bic)}</ram:ProprietaryID>` : ""}
        </ram:PayeePartyCreditorFinancialAccount>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice
  xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>urn:factur-x.eu:1p0:basic</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${echapperXml(facture.numero)}</ram:ID>
    <ram:TypeCode>${facture.subtype === "avoir" ? "381" : facture.subtype === "acompte" ? "386" : "380"}</ram:TypeCode>
    <ram:IssueDateTime>
      <udt:DateTimeString format="102">${dateCII(facture.dateEmission)}</udt:DateTimeString>
    </ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>${lignesXml}
    <ram:ApplicableHeaderTradeAgreement>${partieVendeur}${partieAcheteur}
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery />
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementPaymentMeans>
        <ram:TypeCode>${codePaiement}</ram:TypeCode>${compteBancaire}
      </ram:SpecifiedTradeSettlementPaymentMeans>
      <ram:ApplicableTradeTax>
        <ram:CalculatedAmount>${montant(totaux.totalTVA)}</ram:CalculatedAmount>
        <ram:TypeCode>VAT</ram:TypeCode>
        ${!facture.tvaApplicable ? `<ram:ExemptionReason>${echapperXml(tva.mentionNonApplicable)}</ram:ExemptionReason>` : ""}
        <ram:BasisAmount>${montant(totaux.totalHT)}</ram:BasisAmount>
        <ram:CategoryCode>${categorieTVA}</ram:CategoryCode>
        <ram:RateApplicablePercent>${tauxTVA}</ram:RateApplicablePercent>
      </ram:ApplicableTradeTax>
      <ram:SpecifiedTradePaymentTerms>
        <ram:DueDateDateTime>
          <udt:DateTimeString format="102">${dateCII(facture.dateEcheance)}</udt:DateTimeString>
        </ram:DueDateDateTime>
      </ram:SpecifiedTradePaymentTerms>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${montant(totaux.totalHT)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${montant(totaux.totalHT)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${montant(totaux.totalTVA)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${montant(totaux.totalTTC)}</ram:GrandTotalAmount>
        <ram:TotalPrepaidAmount>${montant(facture.acompteVerse)}</ram:TotalPrepaidAmount>
        <ram:DuePayableAmount>${montant(resteAPayer)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
      ${facture.subtype === "avoir" && facture.linkedNumber ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${echapperXml(facture.linkedNumber)}</ram:IssuerAssignedID></ram:InvoiceReferencedDocument>` : ""}
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`;
}

export function telechargerXmlFacturX(
  facture: Facture,
  client: Client | undefined,
  settings: Settings,
): void {
  const xml = genererXmlFacturX(facture, client, settings);
  const blob = new Blob([xml], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${facture.numero}-facturx.xml`;
  a.click();
  URL.revokeObjectURL(url);
}
