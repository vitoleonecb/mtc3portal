import React, { useState, useContext } from 'react';
import { Outlet, useLocation, useMatch } from 'react-router-dom';

import { MenuBarIcon, AccountAvatarButton } from '../Icons.jsx';
import { NextButton } from '../Buttons.jsx';
import { ProgressBar } from '../Icons.jsx';
import { ProgressContext } from '../context/ProgressContext';
import { EditorSubmitContext } from '../context/EditorSubmitContext.jsx';
import { ScrollBackgroundLayer } from '../components/ScrollBackgroundLayer.jsx';
import { HeadingContrast } from '../components/HeadingContrast.jsx';

export function Root() {
  const [submitHandler, setSubmitHandler] = useState(null);
  const { pathname, key: locationKey } = useLocation();
  const { state: progressState, moduleStatus } = useContext(ProgressContext);

  const isEditor =
    pathname.includes('prompts/edit') ||
    pathname.includes('/materials/edit');
  const isPromptReader = useMatch('workshops/:workshopId/modules/:moduleId/prompts/:promptId');

  // In "open" phase we show the progress bar; in other phases (processing,
  // completed, etc.) we hide it but still treat the route as a reader.
  const isOpenPhaseReader = !!(isPromptReader && moduleStatus === 'open');

  const showProgressBar = isOpenPhaseReader && !isEditor;
  const showSubmitButton = isEditor && !!submitHandler;
  const isLoggedIn = !!localStorage.getItem('accessToken');
  const showAvatar = isLoggedIn && !isOpenPhaseReader; // hide avatar when logged out or during open-phase reader
 
  return (
    <>
      <HeadingContrast />

      {/* Scroll-linked background overlay that anchors tiles to
          document height but does not affect layout or scroll. */}
      <ScrollBackgroundLayer
        variant="dots-haze"
        density="medium"
        seed={`${pathname}-${locationKey}`}
        className="appBackgroundLayer"
      />

      <div
        className="menuBarIconContainer"
        style={{
          display: 'grid',
          gridTemplateColumns:
            showSubmitButton && showAvatar
              ? 'auto 1fr auto'   // editor: menu, submit, avatar
              : showSubmitButton && !showAvatar
              ? 'auto 1fr'        // editor edge-case without avatar (unused today)
              : showProgressBar && !showAvatar
              ? 'auto 1fr'        // open reader: menu + progress bar only
              : showAvatar
              ? 'auto 1fr auto'   // default pages: menu, spacer, avatar
              : 'auto',
          alignItems: 'center'
        }}
      >
        <MenuBarIcon />

        {/* Middle column: submit button (editor) or progress bar (open reader) */}
        {showSubmitButton && (
          <NextButton text="Submit" onClick={() => submitHandler && submitHandler()} />
        )}
        {showProgressBar && (
          <ProgressBar current={progressState.current} max={progressState.max} />
        )}
        {/* Right column: account avatar (hidden only in open-phase reader) */}
        {showAvatar && <AccountAvatarButton />}
      </div>

      <div className="body">
        <EditorSubmitContext.Provider value={setSubmitHandler}>
          <Outlet />
        </EditorSubmitContext.Provider>
      </div>
    </>
  );
}
