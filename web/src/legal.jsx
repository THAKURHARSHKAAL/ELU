import { Sheet } from './ui.jsx';

// First drafts. A lawyer should check them, and the contact details must be filled in, before ELU is published.
const TEXT = {
  terms: ['Terms of Service', [
    ['Who can use ELU', 'You must be 18 or older. One person, one account. Don’t pretend to be someone else.'],
    ['Be decent', 'No abuse, hate, sexual content, threats, scams or spam, in rooms, chats, photos, names or anywhere else. We can remove content and suspend accounts that break this.'],
    ['Your content', 'What you post stays yours. You let ELU show it to other people so the app can work.'],
    ['Diamonds, beans and coins', 'Diamonds are bought and spent inside ELU. Beans come from gifts and can be cashed out once we have checked the request. Coins are free, only for games, and are never worth money.'],
    ['Lucky boxes', 'A lucky box is a gift to the people in a room. Opening one is free. Nobody can stake diamonds or coins on it, and what nobody takes goes back to the person who sent it.'],
    ['Agencies', 'An agency brings hosts to ELU. ELU pays it on top; nothing is taken from what a host earns. A host can leave at any time. ELU can close an agency that breaks these terms.'],
    ['SVIP, special IDs and treasure boxes', 'SVIP comes from the diamonds you bought; a refund can lower it. A special ID is yours for the days shown, then your own ID is back. Treasure boxes, free gifts and task rewards are never sold, and are not worth money.'],
    ['First purchase gift', 'The gift with your first purchase comes once per person. It can be taken back if that purchase is refunded.'],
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
    ['Who helps us run ELU', 'Google Firebase for login, LiveKit for voice and Razorpay for payments. When a room watches a video, your phone loads it from YouTube, and Google can see that.'],
    ['Deleting your account', 'Settings, then Delete account, removes your profile, photos, posts and chats. We keep money records because accounting rules ask for them.'],
  ]],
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
