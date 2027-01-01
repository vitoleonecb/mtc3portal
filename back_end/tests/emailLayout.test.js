import test from 'node:test';
import assert from 'node:assert/strict';
import { renderEmail } from '../templates/emails/emailLayout.js';
import { responseDeclinedEmail } from '../templates/emails/responseDeclined.js';

test('email layout escapes user text and link attributes while preserving a text alternative', () => {
  const result = renderEmail({
    subject: 'Invitation\nfor Alex', preheader: 'A & B', title: '<Workshop>',
    paragraphs: ['Tom & <Sam>'], details: [['Place', 'A "room"']],
    action: { label: 'Open <page>', url: 'https://example.test/?a=1&b=2' },
    family: 'workshop', seed: '42:workshop', appBaseUrl: 'https://example.test',
  });
  assert.equal(result.subject, 'Invitation for Alex');
  assert.match(result.html, /&lt;Workshop&gt;/);
  assert.match(result.html, /Tom &amp; &lt;Sam&gt;/);
  assert.match(result.html, /A &quot;room&quot;/);
  assert.match(result.html, /a=1&amp;b=2/);
  assert.match(result.text, /Tom & <Sam>/);
  assert.match(result.html, /email-art\/\w+\.png/);
  assert.match(result.html, /background="https:\/\/example\.test\/email-art\/background-[1-8]\.png"/);
  assert.doesNotMatch(result.html, /<svg|position:absolute/);
});

test('art selection is stable for the same message and unsafe URLs do not become links', () => {
  const input = { subject: 'Notice', title: 'Notice', action: { label: 'Go', url: 'javascript:alert(1)' },
    family: 'showcase', seed: '42:showcase', appBaseUrl: 'https://example.test' };
  const first = renderEmail(input);
  assert.equal(first.html, renderEmail(input).html);
  assert.doesNotMatch(first.html, /href="javascript:/);
});

test('decline notice includes a known edit deadline only while editing is available', () => {
  const open = responseDeclinedEmail({ workshopName: 'Workshop', moduleName: 'Module',
    deadlineDate: 'January 2, 2027 at 5:00 PM', canEdit: true,
    actionUrl: 'https://example.test/workshops/60/modules/115/prompts/157', userId: 68 });
  assert.match(open.text, /Edit by: January 2, 2027 at 5:00 PM/);
  assert.match(open.text, /Edit response: https:\/\/example\.test\/workshops\/60\/modules\/115\/prompts\/157/);
  const closed = responseDeclinedEmail({ workshopName: 'Workshop', moduleName: 'Module',
    deadlineDate: null, canEdit: false, actionUrl: 'https://example.test/workshops/60/modules', userId: 68 });
  assert.doesNotMatch(closed.text, /Edit response|Edit by:/);
  assert.match(closed.text, /Submissions are now closed/);
});
