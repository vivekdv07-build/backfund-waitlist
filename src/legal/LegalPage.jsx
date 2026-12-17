import privacyDocument from './privacy.html?raw';
import termsDocument from './terms.html?raw';
import cookiesDocument from './cookies.html?raw';
import grievanceDocument from './grievance.html?raw';

const documents = {
  'privacy.html': privacyDocument,
  'terms.html': termsDocument,
  'cookies.html': cookiesDocument,
  'grievance.html': grievanceDocument
};

function readBody(documentHtml) {
  return documentHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? '';
}

export default function LegalPage() {
  const fileName = window.location.pathname.split('/').pop().toLowerCase();
  const source = documents[fileName] ?? privacyDocument;
  const body = readBody(source);

  return <div className="legal-page" dangerouslySetInnerHTML={{ __html: body }} />;
}
