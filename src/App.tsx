import { useEffect, useState } from 'react';
import { ParticipantApp } from './participant/ParticipantApp';
import { ResearcherApp } from './researcher/ResearcherApp';
import { ResearcherGate } from './researcher/ResearcherGate';
import { rememberResearcherKey, rememberedResearcherKey } from './lib/api';
import type { ConditionId } from './lib/types';

function parseHash() {
  const [path, query = ''] = window.location.hash.replace(/^#/, '').split('?');
  return { path: path || '/', params: new URLSearchParams(query) };
}

export function App() {
  const [route, setRoute] = useState(parseHash);
  const [researcherKey, setResearcherKey] = useState<string | null>(() => rememberedResearcherKey());
  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route.path === '/researcher') {
    if (!researcherKey) return <ResearcherGate onUnlock={(key) => { rememberResearcherKey(key); setResearcherKey(key); }} />;
    return <ResearcherApp researcherKey={researcherKey} />;
  }
  if (route.path === '/demo') {
    const c = route.params.get('condition');
    const forced: ConditionId | undefined = c === 'A' || c === 'B' ? c : undefined;
    return <ParticipantApp key="demo" mode="demo" forcedCondition={forced} code={route.params.get('code')} />;
  }
  return <ParticipantApp key="live" mode="live" code={new URLSearchParams(window.location.search).get('code')} />;
}
