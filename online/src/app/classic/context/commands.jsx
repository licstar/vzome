
import { createContext, useContext } from "solid-js";

import { subController, useEditor } from "../../framework/context/editor.jsx";
import {
  browserPersistenceProvider,
  designNameFromFileName,
  persistenceFileName,
} from "../../framework/persistence.mjs";
import { useSymmetry } from './symmetry.jsx';
import { saveTextFileAs, saveTextFile } from "../../../viewer/util/files.js";
import { useViewer } from "../../../viewer/context/viewer.jsx";
import { useImageCapture } from "../../../viewer/context/export.jsx";

let menuKeyEventsSuspended = false;

export const suspendMenuKeyEvents = () => menuKeyEventsSuspended = true;
export const resumeMenuKeyEvents = () => menuKeyEventsSuspended = false;

const CommandsContext = createContext();

export const CommandsProvider = props =>
{
  const { rootController, controllerAction, state, setState, setEdited } = useEditor();
  const { showPolytopesDialog, symmetryController } = useSymmetry();
  const { exportAs, setProblem } = useViewer();
  const { captureImage } = useImageCapture();
  const persistenceProvider = browserPersistenceProvider();
  const globalAction   = action => () => controllerAction( rootController(), action );
  const undoRedoAction = action => () => controllerAction( subController( rootController(), 'undoRedo' ), action );
  const symmetryAction = ( symm, action ) => () => controllerAction( subController( rootController(), `symmetry.${symm}` ), action );
  
  const markSaved = name =>
  {
    setState( 'designName', designNameFromFileName( name ) );
    controllerAction( rootController(), 'clearChanges' );
    setEdited( false );
  }

  const captureThumbnail = async () =>
  {
    for ( const format of [ 'image/webp', 'image/png' ] ) {
      try {
        const thumbnail = await Promise.race( [
          captureImage( format ),
          new Promise( ( _, reject ) =>
            setTimeout( () => reject( new Error( `Image capture timed out for ${format}.` ) ), 2000 )
          ),
        ] );
        if ( thumbnail?.size )
          return thumbnail;
      } catch ( error ) {
        console.warn( `Unable to capture a ${format} persistence thumbnail:`, error );
      }
    }
    return undefined;
  }

  const saveWithProvider = async text =>
  {
    if ( !persistenceProvider?.save || state.persistenceReadOnly )
      throw new Error( 'This design is read-only.' );
    const name = persistenceFileName( state?.designName );
    const thumbnail = await captureThumbnail();
    const result = await persistenceProvider.save( {
      name,
      contents: text,
      mimeType: 'application/vnd.vzome+xml',
      thumbnail,
    } );
    markSaved( result?.name || name );
  }

  const doSave = ( chooseFile = false ) =>
  {
    let name;
    exportAs( 'vZome' )
      .then( async text => {
        if ( persistenceProvider?.save && !chooseFile )
          return saveWithProvider( text );
        name = state?.designName || 'untitled';
        const mimeType = 'application/xml';
        if ( state.fileHandle && !chooseFile )
          return saveTextFile( state.fileHandle, text, mimeType )
        else
          return saveTextFileAs( name + '.vZome', text, mimeType );
      })
      .then( result => {
        if ( !result )
          return;
        const { handle, success } = result;
        if ( success ) {
          if ( !!handle ) { // file system API supported
            setState( 'fileHandle', handle );
            name = handle.name;
          }
          markSaved( name );
        }
      })
      .catch( error => {
        console.error( 'Save failed:', error );
        setProblem( error?.message || 'Unable to save the vZome design.' );
      } );
  }
  
  const doCut = () =>
  {
    exportAs( 'cmesh', { selection: true } )
      .then( text => {
        navigator.clipboard .writeText( text );
        controllerAction( rootController(), 'Delete' );
      });
  }
  const doCopy = () =>
  {
    exportAs( 'cmesh', { selection: true } )
      .then( text => {
        navigator.clipboard .writeText( text );
      });
  }
  const doPaste = () =>
  {
    if ( ! navigator.clipboard .readText ) {
      console.warn( 'Clipboard paste is not supported in this browser.' );
      setState( 'problem', 'Clipboard paste is not supported in this browser.' );
      return;
    }
    navigator.clipboard .readText()
      .then( text => {
        controllerAction( rootController(), "ImportColoredMeshJson/clipboard", { vef: text } )
      });
  }
      
  const commands = {};

  const listeners = new Set();
  const registerKeyListener = ( modifiers, deleteKey, key, handler ) =>
  {
    const listenerName = deleteKey? "⌫" : modifiers + key;
    if ( ! listeners .has( listenerName ) ) {
      console.log( `addEventListener ${listenerName}` );
      const targetCodes = deleteKey? [ 'Delete', 'Backspace' ] : [ "Key" + key.toUpperCase() ];
      const hasMeta = !! modifiers ?.includes( '⌘' );
      const hasControl = !! modifiers ?.includes( '⌃' );
      const hasShift = !! modifiers ?.includes( '⇧' );
      const hasOption = !! modifiers ?.includes( '⌥' );
      document.body .addEventListener( "keydown", evt => {
        if ( menuKeyEventsSuspended )
          return;
        if ( targetCodes .indexOf( evt.code ) < 0 )
          return;
        if ( hasMeta !== evt.metaKey )
          return;
        if ( hasControl !== evt.ctrlKey )
          return;
        if ( hasShift !== evt.shiftKey )
          return;
        if ( hasOption !== evt.altKey )
          return;
        evt .preventDefault(); // Why doesn't this work for ⌘N?
        handler();
      } );
      listeners .add( listenerName );
    }
  }

  const isMac = navigator.userAgentData?.platform === 'macOS' || navigator.userAgent .includes( 'Macintosh' );

  const createCommand = ( action, keyEquiv, handler=globalAction(action) ) =>
  {
    let keystroke = '';  
    if ( !! keyEquiv ) {
      let modifiers = keyEquiv.mods;
      let prefix = modifiers;
      if ( !isMac && modifiers ) {
        modifiers = modifiers .replace( '⌘', '⌃' );
        prefix = '';
        if ( modifiers .includes( '⌃' ) )
          prefix += 'Ctrl';
        if ( modifiers .includes( '⇧' ) )
          prefix += prefix? '+Shift' : 'Shift';
        if ( modifiers .includes( '⌥' ) )
          prefix += prefix? '+Alt' : 'Alt';
        if ( prefix )
          prefix += '-';
      }
      registerKeyListener( modifiers, keyEquiv.deleteKey, keyEquiv.key, handler );
      keystroke = (!keyEquiv)? '' : ( keyEquiv.deleteKey? "⌫" : prefix + keyEquiv.key );
    }
    if ( !! commands[ action ] ) {
      console.warn( `Command for action ${action} is being replaced; original key binding may be lost.` );
    }
    commands[ action ] = { keystroke, handler };
    return commands[ action ];
  }
  const getCommand = action =>
  {
    let command = commands[ action ];
    if ( !command ) {
      command = createCommand( action );
    }
    return command;
  }
  
  createCommand( 'Save',              { mods:"⌘",  key:"S" }, doSave );
  createCommand( 'SaveAs',            { mods:"⌥⌘", key:"S" }, () => doSave( true ) );

  createCommand( 'undo',              { mods:"⌘",  key:"Z" }, undoRedoAction( 'undo' ) );
  createCommand( 'undoAll',           { mods:"⌥⌘", key:"Z" }, undoRedoAction( 'undoAll' ) );
  createCommand( 'redo',              { mods:"⌘",  key:"Y" }, undoRedoAction( 'redo' ) );
  createCommand( 'redoAll',           { mods:"⌥⌘", key:"Y" }, undoRedoAction( 'redoAll' ) );

  createCommand( 'Cut',               { mods:"⌘",  key:"X" }, doCut );
  createCommand( 'Copy',              { mods:"⌘",  key:"C" }, doCopy );
  createCommand( 'Paste',             { mods:"⌘",  key:"V" }, doPaste );
  createCommand( 'Delete',            { deleteKey: true } );

  createCommand( 'SelectAll',         { mods:"⌘",  key:"A" } );
  createCommand( 'SelectNeighbors',   { mods:"⌥⌘", key:"A" } );
  createCommand( 'InvertSelection' );

  createCommand( 'GroupSelection/group',   { mods:"⌘", key:"G" } );
  createCommand( 'GroupSelection/ungroup', { mods:"⌥⌘", key:"G" } );

  createCommand( 'hideball',               { mods:"⌃", key:"H" } );
  createCommand( 'ShowHidden',             { mods:"⌥⌃", key:"H" } );

  createCommand( 'JoinPoints/CLOSED_LOOP', { mods:"⌘",  key:"J" } );
  createCommand( 'JoinPoints/CHAIN_BALLS', { mods:"⌥⌘", key:"J" } );
  createCommand( 'panel',                  { mods:"⌘",  key:"P" } );
  createCommand( 'Parallelepiped',         { mods:"⇧⌘", key:"P" } );

  createCommand( 'icosasymm',          { mods:"⌘",  key:"I" }, symmetryAction( 'icosahedral', 'icosasymm' ) );
  createCommand( 'octasymm',           { mods:"⌥⌘", key:"C" }, symmetryAction( 'octahedral', 'octasymm' ) );
  createCommand( 'tetrasymm',          { mods:"⌥⌘", key:"T" }, symmetryAction( 'octahedral', 'tetrasymm' ) );
  createCommand( 'showPolytopeDialog', { mods:"⌥⌘", key:"P" }, showPolytopesDialog );

  // Route Replace With Panels through the symmetry controller so it appends the
  // current system and style (mode) like the desktop app does.
  createCommand( 'ReplaceWithShape', undefined, () => controllerAction( symmetryController(), 'ReplaceWithShape' ) );

  const createCustomCommands = items => {
    items .forEach( item => {
      if ( item .action && ! commands[ item .action ] ) {
        createCommand( item .action, item .key? { mods: item .mods || '⌥⌃', key: item .key } : undefined );
      } else if ( !! item .submenu ) {
        createCustomCommands( item .submenu );
      }
    } );
  }
  const customMenuItems = localStorage .getItem( 'vzome-custom-menu' );
  if ( customMenuItems ) {
    try {
      const items = JSON .parse( customMenuItems );
      createCustomCommands( items );
    }
    catch ( e ) {
      console.error( "Error parsing custom menu items from localStorage:", e );
    }
  }

  return (
    <CommandsContext.Provider value={{ registerKeyListener, getCommand }}>
      {props.children}
    </CommandsContext.Provider>
  );
}

export const useCommands = () => useContext( CommandsContext );
