import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { careApi, emailApi } from '@/api/email-care';
import { ChannelDetailScreen, EmailThreadScreen, TicketScreen } from './detail';
import { useEngine, call, ago } from '@/ui/data';
import { Card, Chips, Chip, EmptyState, ErrorState, GoButton, Headline, Lift, OfflineState, Page, Row, Screen, Skeleton, StTop, Sub, TipTarget, TitleTop, useOverlay, type BackgroundName, type IconName, TypingInput } from '@/ui';
import { color as C, font, type } from '@/ui/tokens';

const STORE = 'steer.care.workspace.v1';
const emailUnsupported = 'This sending feature is not available in the STEER email engine yet.';
const careUnsupported = 'The STEER support API does not expose this feature yet.';
type Route = 'email' | 'thread' | 'emailSetup' | 'sending' | 'forward' | 'delivery' | 'business' | 'care' | 'ticket' | 'knowledge' | 'setup' | 'insights' | 'staff' | 'channels' | 'channel' | 'webchat' | 'escalations';

export default function EmailCareScreen({ route }: { route: Route }) {
  if (route === 'email') return <EmailInbox />;
  if (route === 'thread') return <EmailThreadScreen />;
  if (route === 'emailSetup') return <EmailSetup />;
  if (route === 'sending' || route === 'forward' || route === 'delivery') return <UnsupportedEmail kind={route} />;
  if (route === 'business') return <BusinessChooser />;
  if (route === 'care') return <CareInbox />;
  if (route === 'ticket') return <TicketScreen />;
  if (route === 'knowledge') return <KnowledgeScreen />;
  if (route === 'setup') return <CareSetup />;
  if (route === 'insights') return <CareInsights />;
  if (route === 'staff') return <StaffScreen />;
  if (route === 'channel') return <ChannelDetailScreen />;
  if (route === 'channels') return <ChannelsScreen />;
  if (route === 'webchat') return <Unavailable title="Customer web chat" text="This view needs a public visitor session. STEER does not expose one inside the signed-in app." back="/care/channels" />;
  return <EscalationsScreen />;
}

function Header({ title, backTo, children }: { title: string; backTo: string; children?: React.ReactNode }) {
  return <><TitleTop title={title} backTo={backTo} />{children}</>;
}
function Title({ text, sub }: { text: string; sub?: string }) {
  return <View style={{ marginTop: 10 }}><Headline lines={[[text, 'k']]} size="l" />{sub ? <Sub>{sub}</Sub> : null}</View>;
}
function Btn({ label, onPress, sub }: { label: string; onPress: () => void; sub?: string }) { return <GoButton label={label} sub={sub} onPress={onPress} />; }
function FormInput({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline }: { label: string; value: string; onChangeText: (s: string) => void; placeholder?: string; secureTextEntry?: boolean; keyboardType?: 'default'|'email-address'|'numeric'; multiline?: boolean }) {
  return <View style={{ marginTop: 12 }}><Text style={type.label}>{label}</Text><TypingInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder || label} placeholderTextColor="#777" secureTextEntry={secureTextEntry} keyboardType={keyboardType} multiline={multiline} style={{ marginTop: 6, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, minHeight: multiline ? 100 : 48, textAlignVertical: multiline ? 'top' : 'center', backgroundColor: 'rgba(255,255,255,.9)', borderWidth: 1, borderColor: 'rgba(0,0,0,.1)', color: C.ink, fontFamily: font.body, fontSize: 15 }} /></View>;
}
function Action({ title, sub, onPress, icon = 'arrow' }: { title: string; sub: string; onPress: () => void; icon?: IconName }) { return <Card><Row icon={icon} title={title} sub={sub} onPress={onPress} /></Card>; }
function ScreenShell({ children, nav = false, dock, bg = 'care-corporate' }: { children: React.ReactNode; nav?: boolean; dock?: React.ReactNode; bg?: BackgroundName }) { return <Screen bg={bg} nav={nav} dock={dock}><Page>{children}</Page></Screen>; }
function useWorkspace() {
  const [id, setId] = useState('');
  useEffect(() => { SecureStore.getItemAsync(STORE).then((value) => setId(value || '')).catch(() => setId('')); }, []);
  const set = async (value: string) => { await SecureStore.setItemAsync(STORE, value); setId(value); };
  return { id, set };
}
function StateBody<T>({ state, retry, empty, children }: { state: ReturnType<typeof useEngine<T>>; retry: () => void; empty: { title: string; text: string; action?: string; onAction?: () => void; icon?: IconName }; children: (data: T) => React.ReactNode }) {
  if (state.state === 'loading') return <Skeleton lines={3} />;
  if (state.state === 'error') return state.error.kind === 'offline' ? <OfflineState what="Email and customer care data" /> : <ErrorState message={state.error.message} onRetry={retry} />;
  return Array.isArray(state.data) && state.data.length === 0 ? <EmptyState {...empty} /> : <>{children(state.data)}</>;
}

function EmailInbox() {
  const messages = useEngine((api) => emailApi.messages(api).then((x) => x.messages), []);
  const accounts = useEngine((api) => emailApi.accounts(api).then((x) => x.accounts), []);
  const [query, setQuery] = useState(''); const [filter, setFilter] = useState('All'); const overlay = useOverlay();
  const visible = useMemo(() => messages.state === 'ok' ? messages.data.filter((m) => (!query || `${m.subject || ''} ${m.sender || ''} ${m.summary || ''}`.toLowerCase().includes(query.toLowerCase())) && (filter !== 'Follow-up' || m.needs_reply)) : [], [messages, query, filter]);
  const account = accounts.state === 'ok' ? accounts.data[0] : undefined;
  return <ScreenShell bg="email" dock={<View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={{flex:1}}><Btn label="Compose" onPress={()=>router.push('/compose' as never)} /></View><Pressable accessibilityRole="button" accessibilityLabel="Manage inbox" onPress={()=>router.push('/email/setup' as never)} style={{minHeight:60,borderRadius:32,paddingHorizontal:18,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,.78)',borderWidth:1,borderColor:'#fff'}}><Text style={type.rowTitle} numberOfLines={1}>{account?'Manage inbox':'Connect inbox'}</Text></Pressable></View>}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}><TitleTop title="Inbox" backTo="/(tabs)/chat" right={<Text style={type.label}>{account ? 'CONNECTED' : 'SETUP'}</Text>} /></View>
    <View style={{ paddingHorizontal: 4 }}>
      <TipTarget tip={{key:'email-inbox',title:'Your connected inbox',text:'Search messages here. STEER shows only messages returned by your connected inbox.'}}><TypingInput accessibilityLabel="Search emails" placeholder="Search emails" value={query} onChangeText={setQuery} style={{ marginTop: 6, borderRadius: 28, minHeight: 50, paddingHorizontal: 18, backgroundColor: 'rgba(255,255,255,.6)', borderWidth: 1, borderColor: '#fff', color: C.ink, fontFamily: font.body }} /></TipTarget>
      <Chips>{['All','Unread','Follow-up'].map((f) => <Chip key={f} label={f} selected={filter === f} onPress={() => setFilter(f)} />)}</Chips>
      {filter === 'Unread' ? <EmptyState icon="mail" title="Unread status isn't available" text="The email API does not track whether a message has been read." /> : <StateBody state={messages} retry={messages.reload} empty={{ icon:'mail', title:'No emails yet', text:account ? 'Sync this inbox to see messages from your connected account.' : 'Connect an inbox, then sync to see its messages.', action:account ? 'Sync inbox' : undefined, onAction:async()=>{try{await call((api)=>emailApi.sync(api,account?.id));messages.reload();overlay.toast('Inbox sync started');}catch(e){overlay.toast(e instanceof Error?e.message:'Sync failed');}} }}>
        {(rows) => visible.length ? visible.map((m) => <Lift key={m.id}><Action title={m.subject || '(no subject)'} sub={`${m.sender || 'Unknown sender'} · ${ago(m.received_at)}${m.summary ? ` · ${m.summary}` : ''}`} icon="mail" onPress={() => router.push(`/email/${encodeURIComponent(m.thread_id || m.id)}` as never)} /></Lift>) : <EmptyState icon="mail" title="No matching messages" text="Try another search or filter." />}
      </StateBody>}
      <View style={{ marginTop: 14, flexDirection:'row', gap:12 }}><Pressable accessibilityRole="button" onPress={async()=>{if(!account){router.push('/email/setup' as never);return;} try{await call((api)=>emailApi.sync(api,account.id));overlay.toast('Inbox synced');messages.reload();}catch(e){overlay.toast(e instanceof Error?e.message:'Sync failed');}}} style={{ padding:14 }}><Text style={type.rowTitle}>↻ Sync now</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>router.push('/email/sending' as never)} style={{ padding:14 }}><Text style={type.rowTitle}>Sending status</Text></Pressable></View>
    </View>
  </ScreenShell>;
}

function EmailSetup() {
 const a=useEngine((api)=>emailApi.accounts(api).then((x)=>x.accounts),[]);
 if(a.state==='loading')return <ScreenShell bg="email-setup"><Header title="Inbox account setup" backTo="/email"/><Skeleton/></ScreenShell>;
 if(a.state==='error')return <ScreenShell bg="email-setup"><Header title="Inbox account setup" backTo="/email"/><ErrorState message={a.error.message} onRetry={a.reload}/></ScreenShell>;
 return <EmailSetupForm key={a.data[0]?.id||'new'} current={a.data[0]} reload={a.reload}/>;
}

function EmailSetupForm({current,reload}:{current?:{id:string;provider:string;host:string|null;port:number;email_address:string|null;username:string|null;label:string};reload:()=>void}) {
 const ov=useOverlay();const [adding,setAdding]=useState(!current),[provider,setProvider]=useState('imap'),[host,setHost]=useState(''),[port,setPort]=useState('993'),[email,setEmail]=useState(''),[password,setPassword]=useState('');const [busy,setBusy]=useState(false);
 return <ScreenShell bg="email-setup"><Header title="Inbox account setup" backTo="/email"/><Title text="Connect an inbox" sub="Credentials are stored by STEER. Use an app password when your email provider requires one."/>
   {current?<Card title="Connected account"><Text style={type.body}>{current.email_address||current.label}</Text><Text style={type.rowSub}>{current.provider} · Password/token stays hidden.</Text><Text style={[type.rowSub,{marginTop:6}]}>The current API does not support editing a saved account. You can disconnect it or add another inbox.</Text></Card>:<EmptyState title="No inbox connected" text="Add an IMAP-compatible account below. STEER does not read or reveal your password."/>}
   {current&&!adding?<Action title="Add another inbox" sub="Connect a separate email account" icon="mail" onPress={()=>setAdding(true)}/>:<><Card title="Account settings"><FormInput label="Provider" value={provider} onChangeText={setProvider} placeholder="imap"/><FormInput label="IMAP host" value={host} onChangeText={setHost} placeholder="imap.example.com"/><FormInput label="Port" value={port} onChangeText={setPort} keyboardType="numeric"/><FormInput label="Email / username" value={email} onChangeText={setEmail} keyboardType="email-address"/><FormInput label="Password or app token" value={password} onChangeText={setPassword} secureTextEntry /></Card>
   <TipTarget tip={{key:'email-setup',title:'Connect an inbox',text:'The password is submitted to your configured STEER server and never displayed after saving.'}}><Btn label={busy?'Saving…':'Connect inbox'} sub="No email is sent" onPress={()=>{if(!host.trim()||!email.trim()||!password)return ov.toast('Complete the host, email and password fields first.');if(current&&current.email_address?.toLowerCase()===email.trim().toLowerCase())return ov.toast('This inbox is already connected. Choose a different email address.');ov.confirm({title:'Connect this inbox?',note:'STEER will store the credentials securely on your configured server. The password remains hidden.',lines:[['Email',email.trim()],['Provider / host',`${provider.trim()} · ${host.trim()}:${port}`],['Message body storage','Off by default']],confirm:'Connect account',onConfirm:async()=>{setBusy(true);try{await call((api)=>emailApi.addAccount(api,{provider:provider.trim(),label:'Inbox',email_address:email.trim(),username:email.trim(),host:host.trim(),port:Number(port)||993,password,use_ssl:true,store_body:false,enabled:true}));setPassword('');reload();return 'Inbox account connected';}finally{setBusy(false);}}});}}/></TipTarget></>}
   {current?<Action title="Disconnect inbox" sub={current.email_address||current.label} icon="alert" onPress={()=>ov.confirm({title:'Disconnect inbox?',lines:[['Account',current.email_address||current.label],['Effect','STEER will stop syncing this inbox.']],confirm:'Disconnect',onConfirm:async()=>{await call((api)=>emailApi.removeAccount(api,current.id));reload();return 'Inbox disconnected';}})}/>:null}
   <Action title="Email sending setup" sub="View current sending availability" onPress={()=>router.push('/email/sending' as never)}/>
 </ScreenShell>;
}

function UnsupportedEmail({kind}:{kind:'sending'|'forward'|'delivery'}) {
 const copy=({sending:['Email sending setup','Configure a sender to send email from STEER.','The engine has no SMTP sender setup or test endpoint.'],forward:['Forward to STEER','Manage private forwarding for this inbox.','The engine does not expose a private forwarding address or forwarding controls.'],delivery:['Message delivery','Review delivery and message status.','The engine does not expose delivery receipts or a delivery timeline.']} as const)[kind];
 return <ScreenShell bg="email-setup"><Header title={copy[0]} backTo={kind==='forward'?'/email/setup':'/email'} /><Title text={copy[1]} sub={copy[2]} /><EmptyState icon="alert" title="Not available yet" text={emailUnsupported} />{kind==='forward'?<Action title="Manage inbox" sub="Return to your connected account" onPress={()=>router.push('/email/setup' as never)} />:null}</ScreenShell>;
}

function BusinessChooser() {
 const workspaces=useEngine((api)=>careApi.workspaces(api),[]);const ws=useWorkspace();
 return <ScreenShell nav={false}><Header title="Choose a business" backTo="/care"/><Title text="Which business?" sub="Choose the support workspace you want to manage." />
   <StateBody state={workspaces} retry={workspaces.reload} empty={{icon:'shield',title:'No businesses yet',text:'Create a workspace to set up customer care.',action:'Create business',onAction:()=>router.push('/care/setup' as never)}}>{(rows)=>rows.map((w)=><Action key={w.id} title={w.name} sub={`${w.role||'Workspace'}${w.waiting ? ` · ${w.waiting} waiting` : ''}`} icon="shield" onPress={async()=>{await ws.set(w.id);router.replace('/care' as never);}} />)}</StateBody>
   <TipTarget tip={{key:'care-business',title:'Choose a business',text:'Tickets, staff and settings are scoped to the selected workspace.'}}><Btn label="Create a business" onPress={()=>router.push('/care/setup' as never)} /></TipTarget>
 </ScreenShell>;
}

function CareInbox() {
 const ws=useWorkspace();const [kind,setKind]=useState<'Queue'|'Escalations'>('Queue');
 const [filter,setFilter]=useState('All');
 const selected=useEngine((api)=>ws.id?careApi.workspace(api,ws.id):Promise.resolve(null),[ws.id]);
 const tickets=useEngine((api)=>ws.id?careApi.tickets(api,ws.id):Promise.resolve([]),[ws.id]);
 if(!ws.id)return <ScreenShell bg="customer-care"><StTop backTo="/(tabs)/steer"/><Title text="Customer care" sub="Choose a business workspace to load its real inbox."/><EmptyState icon="shield" title="Choose a business" text="Your customer messages and team belong to a workspace." action="Choose workspace" onAction={()=>router.push('/care/business' as never)}/><TipTarget tip={{key:'care-inbox',title:'Your care inbox',text:'Switch between the ticket queue and active escalations for the chosen business.'}}><Text style={{height:1}} /></TipTarget></ScreenShell>;
 return <ScreenShell bg="customer-care"><StTop backTo="/(tabs)/steer"/><Title text="Customer care inbox" sub={selected.state==='ok'?selected.data?.name:'Loading workspace…'} /><Action title="Change workspace" sub="Switch business" icon="shield" onPress={()=>router.push('/care/business' as never)} />
  <TipTarget tip={{key:'care-inbox-main',title:'Queue and escalations',text:'Queue lists tickets that need staff attention. Escalations are handoffs waiting for a person.'}}><Chips><Chip label="Queue" selected={kind==='Queue'} onPress={()=>setKind('Queue')} /><Chip label="Escalations" selected={kind==='Escalations'} onPress={()=>router.push('/care/whatsapp-escalation' as never)} /></Chips></TipTarget>
  <Chips>{['All','Needs staff','Waiting','High priority'].map((x)=><Chip key={x} label={x} selected={filter===x} onPress={()=>setFilter(x)}/>)}</Chips>
  <StateBody state={tickets} retry={tickets.reload} empty={{icon:'chat',title:'No open tickets',text:'New customer conversations will appear here when the workspace receives them.'}}>{(rows)=>{const shown=rows.filter((t)=>filter==='All'||(filter==='Needs staff'?t.status==='waiting_staff':filter==='Waiting'?t.status==='waiting_customer':t.priority==='high'));return shown.length?shown.map((t)=><Action key={t.id} title={t.subject||t.code||'Customer conversation'} sub={`${t.channel} · ${t.status} · ${t.priority||'normal'} priority`} icon="chat" onPress={()=>router.push(`/care/ticket/${encodeURIComponent(t.id)}` as never)} />):<EmptyState icon="chat" title="No tickets match this filter" text="Choose another filter to see tickets returned by this workspace."/>;}}</StateBody>
  <Card title="Workspace tools"><Row first icon="book" title="Knowledge base" sub="FAQs, policies and products" onPress={()=>router.push('/care/knowledge' as never)}/><Row icon="gear" title="Business setup" sub="Greeting, tone and handoff" onPress={()=>router.push('/care/setup' as never)}/><Row icon="grid" title="Insights" sub="Support analytics" onPress={()=>router.push('/care/insights' as never)}/><Row icon="chat" title="Channels" sub="Connection details and availability" onPress={()=>router.push('/care/channels' as never)}/><Row icon="shield" title="Staff" sub="Workspace membership" onPress={()=>router.push('/care/staff' as never)}/></Card>
 </ScreenShell>;
}

function KnowledgeScreen() {
 const ws=useWorkspace();const items=useEngine((api)=>ws.id?careApi.knowledge(api,ws.id):Promise.resolve([]),[ws.id]);const ov=useOverlay();const [title,setTitle]=useState(''),[content,setContent]=useState(''),[kind,setKind]=useState('faq');
 return <ScreenShell nav={false}><Header title="Knowledge" backTo="/care"/><Title text="Teach customer care" sub="Only add information confirmed by your business." />
 {ws.id?<StateBody state={items} retry={items.reload} empty={{icon:'book',title:'No knowledge yet',text:'Add an FAQ, policy or product detail to help the support assistant.'}}>{(rows)=><>{rows.map((x)=><Action key={x.id} title={x.title} sub={`${x.kind} · ${x.active===false?'Inactive':'Active'}`} icon="book" onPress={()=>ov.sheet(x.title,()=> <Text style={type.body}>{x.content}</Text>)}/>)}</>}</StateBody>:<EmptyState icon="shield" title="Choose a business" text="Knowledge belongs to a customer-care workspace." action="Choose workspace" onAction={()=>router.push('/care/business' as never)}/>}
 <Card title="Add knowledge"><FormInput label="Title" value={title} onChangeText={setTitle}/><FormInput label="Answer or detail" value={content} onChangeText={setContent} multiline/><Chips>{['faq','policy','product','doc'].map((x)=><Chip key={x} label={x.toUpperCase()} selected={kind===x} onPress={()=>setKind(x)} />)}</Chips></Card>
 <Btn label="Add to knowledge" onPress={()=>{if(!ws.id)return router.push('/care/business' as never);if(!title.trim()||!content.trim())return ov.toast('Add both a title and an answer.');ov.confirm({title:'Add this knowledge?',lines:[['Type',kind],['Title',title.trim()],['Content',content.trim()]],confirm:'Add knowledge',onConfirm:async()=>{await call((api)=>careApi.addKnowledge(api,ws.id,{title:title.trim(),content:content.trim(),kind}));setTitle('');setContent('');items.reload();return 'Knowledge added';}})}}/>
 </ScreenShell>;
}

function CareSetup() {
 const ws=useWorkspace();const current=useEngine((api)=>ws.id?careApi.workspace(api,ws.id):Promise.resolve(null),[ws.id]);
 if(ws.id&&current.state==='loading')return <ScreenShell nav={false}><Header title="Business setup" backTo="/care"/><Skeleton/></ScreenShell>;
 if(ws.id&&current.state==='error')return <ScreenShell nav={false}><Header title="Business setup" backTo="/care"/><ErrorState message={current.error.message} onRetry={current.reload}/></ScreenShell>;
 return <CareSetupForm key={ws.id||'new'} workspaceId={ws.id} initial={current.state==='ok'?current.data:null} onCreated={ws.set}/>;
}

function CareSetupForm({workspaceId,initial,onCreated}:{workspaceId:string;initial:{id:string;name:string;greeting?:string|null;tone?:string|null;timezone?:string|null;handoff_message?:string|null}|null;onCreated:(id:string)=>Promise<void>}) {
 const ov=useOverlay();const [name,setName]=useState(initial?.name||''),[greeting,setGreeting]=useState(initial?.greeting||''),[tone,setTone]=useState(initial?.tone||''),[timezone,setTimezone]=useState(initial?.timezone||'Africa/Lagos'),[handoff,setHandoff]=useState(initial?.handoff_message||'');
 return <ScreenShell nav={false}><Header title="Business setup" backTo="/care"/><Title text={workspaceId?'Customer care setup':'Create a business'} sub="Set how the assistant greets customers and when it hands a conversation to your team."/>
 <Card title="Workspace details"><FormInput label="Business name" value={name} onChangeText={setName}/><FormInput label="Greeting" value={greeting} onChangeText={setGreeting} multiline/><FormInput label="Tone" value={tone} onChangeText={setTone} placeholder="Friendly, concise, professional"/><FormInput label="Timezone" value={timezone} onChangeText={setTimezone}/><FormInput label="Handoff message" value={handoff} onChangeText={setHandoff} multiline/></Card>
 <Btn label={workspaceId?'Save setup':'Create business'} onPress={()=>{if(!name.trim())return ov.toast('Enter a business name.');const payload={name:name.trim(),greeting:greeting.trim()||null,tone:tone.trim()||null,timezone:timezone.trim()||null,handoff_message:handoff.trim()||null};ov.confirm({title:workspaceId?'Save customer care setup?':'Create this business?',lines:[['Business',name.trim()],['Greeting',greeting.trim()||'Not set'],['Tone',tone.trim()||'Not set']],confirm:workspaceId?'Save changes':'Create business',onConfirm:async()=>{const result=await call((api)=>workspaceId?careApi.updateWorkspace(api,workspaceId,payload):careApi.createWorkspace(api,payload));await onCreated(result.id);return workspaceId?'Business setup saved':'Business created';}})}}/>
 <Action title="Staff and channels" sub="Manage access and connected customer channels" onPress={()=>router.push('/care/channels' as never)}/>
 </ScreenShell>;
}

function CareInsights() {
 const ws=useWorkspace();const [days,setDays]=useState(7);const data=useEngine((api)=>ws.id?careApi.analytics(api,ws.id,days):Promise.resolve({}),[ws.id,days]);
 if(!ws.id)return <ScreenShell nav={false}><Header title="Customer care insights" backTo="/care"/><EmptyState icon="shield" title="Choose a business" text="Analytics belong to a customer-care workspace." action="Choose workspace" onAction={()=>router.push('/care/business' as never)}/></ScreenShell>;
 return <ScreenShell nav={false}><Header title="Customer care insights" backTo="/care"/><Title text="Support insights" sub="Metrics returned by your selected workspace."/><Chips>{[1,7,30].map(x=><Chip key={x} label={`${x} day${x===1?'':'s'}`} selected={days===x} onPress={()=>setDays(x)}/>)}</Chips>
 <StateBody state={data} retry={data.reload} empty={{icon:'grid',title:'No analytics yet',text:'Metrics will appear after this workspace has support activity.'}}>{(metrics)=><Card title={`Last ${days} days`}>{Object.entries(metrics).filter(([k])=>k!=='days').map(([k,v])=><Row key={k} icon="grid" title={k.replaceAll('_',' ')} value={typeof v==='string'||typeof v==='number'?String(v):'—'}/>)}</Card>}</StateBody>
 <EmptyState icon="alert" title="Export is unavailable" text="The support API does not currently provide analytics export."/>
 </ScreenShell>;
}

function StaffScreen() {
 const ws=useWorkspace();const data=useEngine((api)=>ws.id?careApi.members(api,ws.id):Promise.resolve([]),[ws.id]);const ov=useOverlay();const [user,setUser]=useState(''),[role,setRole]=useState('agent');
 if(!ws.id)return <ScreenShell nav={false}><Header title="Business staff" backTo="/care"/><EmptyState icon="shield" title="Choose a business" text="Workspace members belong to a business." action="Choose workspace" onAction={()=>router.push('/care/business' as never)}/></ScreenShell>;
 return <ScreenShell nav={false}><Header title="Business staff" backTo="/care"/><Title text="Workspace access" sub="User IDs and roles are managed by the STEER account owner."/>
 <StateBody state={data} retry={data.reload} empty={{icon:'shield',title:'No staff members returned',text:'The workspace member list is empty.'}}>{(rows)=><>{rows.map((m)=><Card key={m.user_id}><Row first icon="shield" title={m.user_id} sub={`Role: ${m.role}`} /><Pressable accessibilityRole="button" onPress={()=>ov.confirm({title:'Remove this member?',lines:[['User',m.user_id],['Access','This person will lose access to this workspace.']],confirm:'Remove member',onConfirm:async()=>{await call((api)=>careApi.removeMember(api,ws.id,m.user_id));data.reload();return 'Member removed';}})}><Text style={{...type.rowTitle,padding:12}}>Remove member</Text></Pressable></Card>)}</>}</StateBody>
 <Card title="Add or update staff"><FormInput label="STEER user ID" value={user} onChangeText={setUser}/><Chips>{['agent','admin','viewer'].map(x=><Chip key={x} label={x} selected={role===x} onPress={()=>setRole(x)}/>)}</Chips></Card>
 <Btn label="Save member access" onPress={()=>{if(!user.trim())return ov.toast('Enter the exact STEER user ID.');ov.confirm({title:'Grant workspace access?',lines:[['STEER user ID',user.trim()],['Role',role]],confirm:'Save access',onConfirm:async()=>{await call((api)=>careApi.setMember(api,ws.id,user.trim(),role));setUser('');data.reload();return 'Member access saved';}})}}/>
 </ScreenShell>;
}

function ChannelsScreen({channel}:{channel?:string}) {
 return <ScreenShell nav={false}><Header title={channel?`${channel} channel`:'Channels & escalation'} backTo={channel?'/care/channels':'/care'}/><Title text={channel||'Customer channels'} sub="Review available ways to contact this business."/><EmptyState icon="alert" title="Channel status is not available" text={`${careUnsupported} No staff channel-list or delivery-status endpoint exists in this build. No connection is assumed.`}/><Action title="Customer web chat" sub="Public visitor sessions are not available in the app" icon="chat" onPress={()=>router.push('/care/web-chat' as never)}/><Action title="Escalations" sub="Review active handoffs" icon="chat" onPress={()=>router.push('/care/whatsapp-escalation' as never)}/></ScreenShell>;
}
function EscalationsScreen() {
 const ws=useWorkspace();const data=useEngine((api)=>ws.id?careApi.escalations(api,ws.id):Promise.resolve([]),[ws.id]);
 if(!ws.id)return <ScreenShell nav={false}><Header title="Escalations" backTo="/care/channels"/><EmptyState icon="shield" title="Choose a business" text="Escalations belong to a customer-care workspace." action="Choose workspace" onAction={()=>router.push('/care/business' as never)}/></ScreenShell>;
 return <ScreenShell nav={false}><Header title="WhatsApp escalation" backTo="/care/channels"/><Title text="WhatsApp handoffs" sub="Active WhatsApp conversations waiting for a person."/>
 <StateBody state={data} retry={data.reload} empty={{icon:'chat',title:'No active escalations',text:'No escalations were returned by this workspace.'}}>{(rows)=>{const whatsApp=rows.filter((x)=>x.channel.toLowerCase()==='whatsapp');return whatsApp.length?whatsApp.map((x)=><Action key={x.id} title={x.reason||'WhatsApp handoff'} sub={`${x.channel} · ${x.status}`} icon="chat" onPress={()=>router.push(`/care/ticket/${encodeURIComponent(x.ticket_id)}` as never)}/>):<EmptyState icon="chat" title="No WhatsApp handoffs" text="There are no active WhatsApp escalations for this workspace."/>;}}</StateBody>
 <EmptyState icon="alert" title="Visitor chat is not available" text="STEER provides the staff ticket and escalation data, but not the active WhatsApp visitor stream in this app."/>
 </ScreenShell>;
}
function Unavailable({title,text,back}:{title:string;text:string;back:string}) { return <ScreenShell nav={false}><Header title={title} backTo={back}/><Title text={title} sub={text}/><EmptyState icon="alert" title="Not available in this app" text="The underlying STEER API does not expose the visitor session required for this screen."/></ScreenShell>; }
