// Short, reviewed paraphrases for demonstration. The official PDF remains the source.
export const ruleDocuments = [
  {
    id: 'DOC-153-O2', ruleId: 'CMR-153-O2', title: 'Oxygen in occupied areas',
    reference: 'Coal Mines Regulations 2017, regulation 153(2)(b)',
    url: 'https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf#page=86',
    keywords: 'oxygen workplace travelway ventilation air',
    text: 'For places where people work or pass, the regulation specifies air with at least 19 percent oxygen. The example check compares a measured oxygen percentage with this threshold. Site conditions and approved variations require human review.'
  },
  {
    id: 'DOC-153-CO2', ruleId: 'CMR-153-CO2', title: 'Carbon dioxide in occupied areas',
    reference: 'Coal Mines Regulations 2017, regulation 153(2)(b)',
    url: 'https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf#page=86',
    keywords: 'carbon dioxide co2 workplace travelway ventilation air',
    text: 'For places where people work or pass, the regulation specifies no more than 0.5 percent carbon dioxide in the air. The example check compares a measured carbon dioxide percentage with this threshold.'
  },
  {
    id: 'DOC-153-RETURN-GAS', ruleId: 'CMR-153-RETURN-GAS', title: 'Inflammable gas in return air',
    reference: 'Coal Mines Regulations 2017, regulation 153(2)(c)',
    url: 'https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf#page=86',
    keywords: 'inflammable methane gas return air ventilating district',
    text: 'The general body of return air in a ventilating district is subject to a 0.75 percent ceiling for inflammable gas. This example check applies only to the return-air scope.'
  },
  {
    id: 'DOC-153-PLACE-GAS', ruleId: 'CMR-153-PLACE-GAS', title: 'Inflammable gas at any place',
    reference: 'Coal Mines Regulations 2017, regulation 153(2)(c)',
    url: 'https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf#page=86',
    keywords: 'inflammable methane gas mine place',
    text: 'The regulation specifies a 1.25 percent ceiling for inflammable gas at any place in the mine. This is a separate scope from the return-air check.'
  },
  {
    id: 'DOC-153-SAMPLING', ruleId: null, title: 'Sampling and records',
    reference: 'Coal Mines Regulations 2017, regulation 153(2)(e)',
    url: 'https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf#page=86',
    keywords: 'sampling sample inspection recording monthly thirty days temperature',
    text: 'For the listed air and temperature conditions, the regulation calls for samples or readings at least once in every 30 days and entries in a bound paged book. MineGuard does not replace that official record.'
  },
  {
    id: 'DOC-166-GAS-RESPONSE', ruleId: null, title: 'Response when gas is detected',
    reference: 'Coal Mines Regulations 2017, regulation 166(2)-(3)',
    url: 'https://www.dgms.gov.in/writereaddata/UploadFile/CoalMinesRegulation2017.pdf#page=92',
    keywords: 'gas detected emergency withdraw inform superior fence ventilation action',
    text: 'The regulation describes withdrawal, notification of a superior official, fencing, and ventilation steps when inflammable or noxious gas is detected. The app only flags observations for human action; it cannot direct an emergency response.'
  }
];

const stop = new Set('the a an is are what which how does do and or for to of in on with from at my our mine rule rules regulation requirement requirements finding findings pending review status'.split(' '));
const canonical = {samples:'sample',sampled:'sample',readings:'reading',recorded:'record',recording:'record',records:'record',gases:'gas'};
const words = text => (String(text || '').toLowerCase().replace(/co₂/g, 'co2').match(/[a-z0-9]+/g) || []).map(word => canonical[word] || word);

export function retrieveDocuments(question, documents = ruleDocuments, limit = 3) {
  const query = [...new Set(words(question).filter(word => word.length > 2 && !stop.has(word)))];
  if (!query.length) return [];
  return documents.map(document => {
    const title = new Set(words(document.title + ' ' + document.keywords + ' ' + (document.ruleId || '')));
    const content = new Set(words(document.text + ' ' + document.reference));
    const score = query.reduce((total, word) => total + (title.has(word) ? 4 : 0) + (content.has(word) ? 1 : 0), 0);
    return { document, score };
  }).filter(row => row.score > 0).sort((a, b) => b.score - a.score || a.document.id.localeCompare(b.document.id)).slice(0, limit).map(row => row.document);
}

export function checkCitations(answer, documents, findings) {
  const normalized = String(answer || '').replace(/[\u2010-\u2015\u2212]/g, '-');
  const known = new Set([...documents.map(d => d.id), ...findings.map(f => `F-${f.id}`)]);
  const cited = [...new Set([...normalized.matchAll(/\[\[([A-Za-z0-9-]+)\]\]/g)].map(match => match[1]))];
  const invalid = cited.filter(id => !known.has(id));
  const mentioned = findings.filter(f => cited.includes(`F-${f.id}`));
  const statusConflict = mentioned.length === 1 && mentioned[0].state !== 'pending_review' && /\b(pending|awaiting|unreviewed)\b/i.test(normalized);
  return { valid: cited.length > 0 && invalid.length === 0 && !statusConflict, cited, invalid, statusConflict, mentioned };
}
