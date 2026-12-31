import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Heart, Trash2 } from 'lucide-react';
import { api, post } from '../api.js';
import { useApp } from '../store.jsx';
import { Avatar, Empty, Go, Loaded, Name, Page, ReportSheet, Tabs, ago, useLoad } from '../ui.jsx';

export function Moment({ m, reload }) {
  const { me } = useApp(), [report, setReport] = useState(false);
  return (
    <article className="moment">
      <header><Link to={`/u/${m.user.id}`} className="row-main"><Avatar user={m.user} /><span><Name user={m.user} /><small>{ago(m.at)}</small></span></Link>
        {m.user.id === me.id ? <Go className="icon" aria-label="Delete" onClick={async () => { if (confirm('Delete this moment?')) { await api('DELETE', `/moments/${m.id}`); await reload(); } }}><Trash2 size={18} /></Go>
          : <button className="icon" aria-label="Report" onClick={() => setReport(true)}><Flag size={18} /></button>}</header>
      <p translate="no" dir="auto">{m.text}</p>
      <Go className={`like ${m.liked ? 'on' : ''}`} aria-pressed={m.liked} aria-label={`Like, ${m.likes}`} onClick={async () => { await post(`/moments/${m.id}/like`); await reload(); }}><Heart size={18} fill={m.liked ? 'currentColor' : 'none'} />{m.likes}</Go>
      {report && <ReportSheet type="moment" id={m.id} onClose={() => setReport(false)} />}
    </article>
  );
}
export function Moments() {
  const [tab, setTab] = useState(''), [text, setText] = useState(''), load = useLoad(`/moments${tab}`);
  return (
    <Page title="Moments">
      <div className="composer"><textarea rows="2" maxLength="500" value={text} onChange={(e) => setText(e.target.value)} placeholder="What’s going on?" aria-label="New moment" />
        <Go className="btn small" disabled={!text.trim()} onClick={async () => { await post('/moments', { text }); setText(''); await load.reload(); }}>Post</Go></div>
      <Tabs value={tab} onChange={setTab} items={[['', 'Everyone'], ['?following=1', 'Following']]} />
      <Loaded load={load}>{(l) => l.length ? l.map((m) => <Moment key={m.id} m={m} reload={load.reload} />) : <Empty title="No moments yet"><p>{tab ? 'Follow people to see their moments here.' : 'Be the first to post.'}</p></Empty>}</Loaded>
    </Page>
  );
}
