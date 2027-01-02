import { Sheet } from './ui.jsx';
import { DEMO } from './api.js';

// First drafts. A lawyer should check them before ELU is published. The contact details come from .env.
const TEXT = {
  terms: ['Terms of Service', [
    ['Who can use ELU', 'You must be 18 or older. One person, one account. Don’t pretend to be someone else.'],
    ['Be decent', 'No abuse, hate, sexual content, threats, scams or spam, in rooms, chats, photos, names or anywhere else. We can remove content and suspend accounts that break this.'],
    ['Your content', 'What you post stays yours. You let ELU show it to other people so the app can work.'],
    ['Coins', 'Coins can be bought or earned for free, and are spent inside ELU. The person who gets a gift receives part of its price in coins. Coins are not money: they can’t be turned back into money, sold to others or used outside ELU.'],
    ['Games', 'Every game is free to enter, and nobody can bet coins. Small prizes come from ELU. Extras bought in a game never change a prize.'],
    ['Lucky boxes', 'A lucky box is a gift to the people in a room. Opening one is free. Nobody can bet coins on it, and what nobody takes goes back to the person who sent it.'],
    ['Agencies', 'An agency brings hosts to ELU. ELU pays it on top; nothing is taken from what a host earns. A host can leave at any time. ELU can close an agency that breaks these terms.'],
    ['SVIP, special IDs and treasure boxes', 'SVIP comes from the coins you bought; a refund can lower it. A special ID is yours for the days shown, then your own ID is back. Treasure boxes, free gifts and task coins are never sold, and are not worth money.'],
    ['First purchase gift', 'The gift with your first purchase comes once per person. It can be taken back if that purchase is refunded.'],
    ['Songs from your phone', 'Only play songs you have the right to share. Everyone in the room hears them. ELU keeps the file only while it plays, and can stop a song or close a room if someone’s rights are broken.'],
    ['Videos', 'Videos in a room come from YouTube, and YouTube’s own terms apply to them.'],
    ['Paid badges', 'VIP and the verified badge last for the days shown and don’t renew by themselves. The verified badge doesn’t prove who someone is.'],
  ]],
  privacy: ['Privacy Policy', [
    ['What we keep', 'Your login ID, name, photo or character, country, gender if you choose to share it, date of birth, posts with their photos and videos, chats, comments, events, gifts and payments.'],
    ['Who sees it', 'People on ELU see your profile, posts and what you say in rooms. Nobody else sees your date of birth. Private chats are not end-to-end encrypted.'],
    ['Profile visits', 'People can see that you looked at their profile. Incognito in Settings turns this off.'],
    ['Accounts on your phone', 'If you add a second account, this phone stays logged in to both until you log out of each one.'],
    ['Feedback', 'What you send under Help and feedback, with its picture or video, is read by the ELU team.'],
    ['Voice', 'Room voice is passed on live. ELU does not record it.'],
    ['Who helps us run ELU', 'Google Firebase for login, LiveKit for voice and Razorpay or Google Play for payments. When a room watches a video, your phone loads it from YouTube, and Google can see that.'],
    ['Deleting your account', 'Settings, then Delete account, removes your profile, photos, posts and chats. We keep money records because accounting rules ask for them.'],
  ]],
  refunds: ['Refunds and cancellation', [
    ['What you buy', 'Coins, VIP and the verified badge are digital. They reach your account within a few minutes of the payment, and nothing is shipped.'],
    ['Paid but got nothing', 'If the money left your account and the coins didn’t come within 24 hours, write to us with the payment ID. We add them or return the money.'],
    ['Paid twice or by mistake', 'Write to us within 7 days. If the coins weren’t used, we return the money.'],
    ['What can’t be returned', 'Coins that were already spent, gifts that were sent, and days of VIP that were used.'],
    ['How long it takes', 'After we agree, the money goes back the way you paid, usually in 5 to 7 working days.'],
    ['Bought in the Play Store app', 'Google Play takes these payments, and its own refund rules apply too. When Google returns the money, the coins are taken back.'],
  ]],
  deletion: ['Delete your ELU account', [
    ['In the app', 'Open Me, then Settings, then Delete account. It happens right away.'],
    ['Without the app', 'Write to us from the email or phone number you log in with, and give your ELU ID. We delete the account within 30 days.'],
    ['What goes', 'Your profile, photos, posts, chats and coins.'],
    ['What stays', 'Payment records, for as long as accounting rules ask for them.'],
  ]],
  contact: ['Contact us', []],
  help: ['Having problems?', [
    ['Google, Facebook or X closes without logging in', 'Check your internet, then try again. In a browser, allow pop-ups for ELU.'],
    ['The SMS code doesn’t arrive', 'Check the country code and number, and wait a minute before asking again. Too many tries can block SMS for a few hours.'],
    ['I forgot my email password', 'Tap the email button, enter your email, then tap Forgot password.'],
    ['I see a new, empty profile', 'You probably used another login last time. Log out and pick the one you used first.'],
  ]],
};
export function Legal({ page, onClose }) {
  const [title, parts] = TEXT[page];
  return <Sheet title={title} onClose={onClose}>{parts.map(([h, t]) => <div key={h}><b>{h}</b><p>{t}</p></div>)}</Sheet>;
}

/** The same texts as pages with their own address. Razorpay and Google Play ask for these links, and they open without logging in. */
export const PAPERS = { '/terms': 'terms', '/privacy': 'privacy', '/refunds': 'refunds', '/delete-account': 'deletion', '/contact': 'contact' };
export function Paper({ page, contact }) {
  const [title, parts] = TEXT[page], write = ['contact', 'refunds', 'deletion', 'privacy'].includes(page);
  return <main className="papers"><header><img src="/icon-192.png" alt="" /><h1>{title}</h1></header>
    {parts.map(([h, t]) => <section key={h}><b>{h}</b><p>{t}</p></section>)}
    {write && <section><b>Write to us</b>{contact?.email ? <p><bdi>{contact.name}</bdi><br /><a href={`mailto:${contact.email}`}>{contact.email}</a><br /><bdi>{contact.address}</bdi></p> : <p>{DEMO ? 'The address shows here once ELU has its server.' : 'The contact address is being added.'}</p>}</section>}
    <nav>{Object.entries(PAPERS).filter(([, p]) => p !== page).map(([to, p]) => <a key={to} href={to}>{TEXT[p][0]}</a>)}<a href="/">Open ELU</a></nav></main>;
}
