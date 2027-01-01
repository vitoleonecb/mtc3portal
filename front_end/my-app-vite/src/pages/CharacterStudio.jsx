import { useLayoutEffect, useMemo, useState } from 'react';
import Troupe from '../components/troupe/troupe.esm.mjs';
import '../components/troupe/troupe.css';
import { CARD_CHARACTERS, RAW_CHARACTERS } from '../components/card-characters.jsx';
import './CharacterStudio.css';

const activities = Object.entries(Troupe.activities).flatMap(([activity, name]) => {
  const choices = Troupe.props[activity];
  return choices
    ? Object.entries(choices).map(([prop, label]) => ({ activity, prop, label: `${name} · ${label}` }))
    : [{ activity, label: name }];
});

// The studio initially showed every figure at the same height. Show the
// requested size changes while retaining that comparison for the others.
const studioSizeAdjustments = { cue: 1.2, opal: 0.7, pip: 0.6, tally: 0.9 };

function Figure({ character, activity = 'idle', prop, paused, flipped = false, height = 170 }) {
  const markup = useMemo(() => Troupe.figure(character.id, { activity, prop, flip: flipped }), [character.id, activity, prop, flipped]);
  return (
    <div
      className={`characterStudioFigure${paused ? ' tr-paused' : ''}`}
      style={{ height: height * (studioSizeAdjustments[character.id] || 1) }}
      aria-label={`${character.name}: ${Troupe.activities[activity]}${prop ? `, ${Troupe.props[activity][prop]}` : ''}`}
      role="img"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function CharacterStudio() {
  const [selectedId, setSelectedId] = useState(Troupe.characters[0].id);
  const [paused, setPaused] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [view, setView] = useState('troupe');
  const selected = Troupe.characters.find((character) => character.id === selectedId) || Troupe.characters[0];

  useLayoutEffect(() => { Troupe.ensureDefs(); }, []);

  return (
    <main className="characterStudio">
      <header className="characterStudioHeader">
        <div>
          <p className="characterStudioEyebrow">MTC3 design workspace</p>
          <h1>Character studio</h1>
          <p>Explore the existing figures and motions before choosing what to change.</p>
        </div>
        <a href="/">Back to site</a>
      </header>

      <div className="characterStudioToolbar" role="group" aria-label="Preview collection">
        <button type="button" aria-pressed={view === 'troupe'} onClick={() => setView('troupe')}>Animated troupe</button>
        <button type="button" aria-pressed={view === 'originals'} onClick={() => setView('originals')}>Original card figures</button>
      </div>

      {view === 'troupe' ? <>
        <section aria-labelledby="roster-heading">
          <div className="characterStudioSectionHeading">
            <div><h2 id="roster-heading">The troupe</h2><p>Choose one of the {Troupe.characters.length} figures to see all its animations.</p></div>
          </div>
          <div className="characterStudioRoster">
            {Troupe.characters.map((character) => (
              <button
                type="button"
                key={character.id}
                className="characterStudioRosterCard"
                aria-pressed={selected.id === character.id}
                onClick={() => setSelectedId(character.id)}
              >
                <span className="characterStudioRosterStage"><Figure character={character} paused={paused} height={118} /></span>
                <span className="characterStudioRosterName"><span className="characterStudioSwatch" style={{ background: character.color }} />{character.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="motion-heading">
          <div className="characterStudioSectionHeading">
            <div>
              <h2 id="motion-heading">{selected.name} in motion</h2>
              <p>{selected.shape}. All {Object.keys(Troupe.activities).length} activities and each prop variation.</p>
            </div>
            <div className="characterStudioControls">
              <button type="button" aria-pressed={paused} onClick={() => setPaused((value) => !value)}>{paused ? 'Play motion' : 'Pause motion'}</button>
              <button type="button" aria-pressed={flipped} onClick={() => setFlipped((value) => !value)}>Mirror figure</button>
            </div>
          </div>
          <div className="characterStudioMotionGrid">
            {activities.map(({ activity, prop, label }) => (
              <article className="characterStudioMotionCard" key={`${activity}-${prop || 'base'}`}>
                <div className="characterStudioMotionStage"><Figure character={selected} activity={activity} prop={prop} paused={paused} flipped={flipped} /></div>
                <h3>{label}</h3>
                <p>{activity}{prop ? ` / ${prop}` : ''}</p>
              </article>
            ))}
          </div>
        </section>
      </> : <>
        <section aria-labelledby="original-heading">
          <div className="characterStudioSectionHeading"><div><h2 id="original-heading">Original silhouettes</h2><p>These four SVGs are static source figures. The card poses below arrange them without motion.</p></div></div>
          <div className="characterStudioOriginalGrid">
            {RAW_CHARACTERS.map((Component, index) => (
              <article className="characterStudioMotionCard" key={Component.name}>
                <div className="characterStudioMotionStage"><Component style={{ width: 'auto', height: 190, maxWidth: '100%' }} /></div>
                <h3>{['Tan', 'Red', 'Black', 'Green'][index]}</h3>
                <p>{Component.name}</p>
              </article>
            ))}
          </div>
        </section>
        <section aria-labelledby="poses-heading">
          <div className="characterStudioSectionHeading"><div><h2 id="poses-heading">Card poses</h2><p>Existing static arrangements from the card character component.</p></div></div>
          <div className="characterStudioOriginalGrid">
            {Object.keys(CARD_CHARACTERS).map((name) => (
              <article className="characterStudioMotionCard" key={name}>
                <div className="characterStudioMotionStage">{(() => {
                  const Pose = CARD_CHARACTERS[name];
                  return <Pose width={120} height={180} />;
                })()}</div>
                <h3>{name.replace(/([A-Z])/g, ' $1')}</h3>
                <p>{name}</p>
              </article>
            ))}
          </div>
        </section>
      </>}
    </main>
  );
}
