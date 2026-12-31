import React, { useState } from 'react';
import { School, Home, Blocks, CircuitBoard, FolderOpen, GraduationCap, Settings, HelpCircle, MoreHorizontal, PanelLeft, Bot, Box } from 'lucide-react';
import type { LangCode } from '../../i18n';
import { t } from '../../i18n';

interface SidebarProps {
  onClassroom?:()=>void;
  launch: (mode: "circuit" | "robot" | "greenhouse") => void;
  currentTab: string;
  setCurrentTab: (tab: 'home' | 'ide' | 'learning' | 'packages' | 'settings' | 'simulator') => void;
  workspaceMode: string;
  setWorkspaceMode: (mode: 'split' | 'code' | 'blockly') => void;
  level: number;
  showExplorer?: boolean;
  setShowExplorer?: React.Dispatch<React.SetStateAction<boolean>>;
  language?: LangCode;
  onOpenSettings?: () => void;
  onOpenHelp?: () => void;
  themeMode?: 'light' | 'dark';
  themeColor?: 'red' | 'sky' | 'cyan' | 'emerald' | 'pink' | 'purple' | 'amber';
}

import './Navigation.css';

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab, setCurrentTab, setShowExplorer, language = 'id',
  onClassroom, onOpenSettings, onOpenHelp, themeMode, launch
}) => {
  const id = language === 'id';
  const sb = (key: string) => t(language, 'sidebar', key);
  const [wide, setWide] = useState(() => {
    try { return localStorage.getItem('robolab.nav.wide') === '1' } catch { return false }
  });
  const [panel,setPanel] = useState<'simulator'|'more'|null>(null);
  const root = React.useRef<HTMLElement>(null);
  const trigger = React.useRef<HTMLButtonElement|null>(null);
  React.useEffect(() => {
    if (!panel) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setPanel(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') { setPanel(null); trigger.current?.focus() }
    }
    root.current?.querySelector<HTMLButtonElement>('.rl-pop button')?.focus();
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return () => {
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[panel]);
  const actions = [
    {key:'packages', icon:Blocks, label:sb('navLibrary'), run:()=>setCurrentTab('packages')},
    {key:'classroom', icon:School, label:'Classroom', run:onClassroom},
    {key:'docs', icon:HelpCircle, label:id?'Panduan':'Docs', run:onOpenHelp},
    {key:'settings', icon:Settings, label:sb('settings'), run:onOpenSettings}
  ];
  const tabs = [
    {key:'home', icon:Home, label:sb('navHome'), run:()=>setCurrentTab('home')},
    {key:'ide', icon:FolderOpen, label:sb('navProject'), run:()=>{
      if(currentTab==='ide') setShowExplorer?.(prev=>!prev);
      else { setCurrentTab('ide'); setShowExplorer?.(true) }
    }},
    {key:'simulator', icon:CircuitBoard, label:'Simulator', run:undefined},
    actions[0],
    {key:'learning', icon:GraduationCap, label:id?'Belajar':'Learn', run:()=>setCurrentTab('learning')},
    ...actions.slice(1),
    {key:'more', icon:MoreHorizontal, label:id?'Lainnya':'More', run:undefined}
  ];
  const modes = [
    {key:'circuit',icon:CircuitBoard,label:'Circuit',run:()=>launch('circuit')},
    {key:'robot',icon:Bot,label:'Robot',run:()=>launch('robot')},
    {key:'greenhouse',icon:Box,label:'3D Design',run:()=>launch('greenhouse')}
  ];
  const toggle = wide ? (id?'Ringkas menu':'Collapse menu') : (id?'Perluas menu':'Expand menu');
  return <nav ref={root} aria-label={id?'Navigasi utama':'Main navigation'}
    className="rl-nav lab-surface" data-wide={wide} data-dark={themeMode==='dark'}
    onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setPanel(null)}}>
    <button className="rl-toggle" title={toggle} aria-label={toggle} aria-pressed={wide}
      onClick={()=>{
        setPanel(null); setWide(!wide);
        try { localStorage.setItem('robolab.nav.wide',wide?'0':'1') } catch { /* session only */ }
      }}><PanelLeft size={19}/>{wide && <span>{toggle}</span>}</button>
    {tabs.map(({key,icon:Icon,label,run})=>{
      const popup = key==='simulator'||key==='more';
      return <button key={key} data-nav={key} title={key==='ide' && currentTab==='ide' ? sb('fileExplorer') : label}
        aria-current={currentTab===key?'page':undefined} aria-expanded={popup?panel===key:undefined}
        data-selected={key==='more' && currentTab==='packages'}
        onClick={e=>{
          if(key==='simulator'||key==='more'){
            trigger.current=e.currentTarget;
            setPanel(panel===key?null:key);
          } else { setPanel(null); run?.() }
        }}><Icon size={21}/><span>{label}</span></button>
    })}
    {panel && <div className="rl-pop" role="group" aria-label={panel==='more'?(id?'Lainnya':'More'):'Simulator'}>
      {(panel==='more'?actions:modes).map(({key,icon:Icon,label,run})=>
        <button key={key} onClick={()=>{setPanel(null);trigger.current?.focus();run?.()}}><Icon size={19}/>{label}</button>)}
    </div>}
  </nav>
};
