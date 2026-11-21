/* Short, contextual guide tips for Codex-owned screens. The guide itself lives in guide.js. */
(function(){
  "use strict";
  const tips={
    "sign-in":[{at:".cx-forgot",title:"Reset your access",text:"Use this if you cannot sign in."}],
    "create-account":[{at:'input[type="password"]',title:"Protect your account",text:"Use a password with at least twelve characters."}],
    "first-open":[{at:"[data-cx-choice]",title:"Choose your focus",text:"Pick the areas where STEER should help first."}],
    "chat":[{at:'.cx-final-quick a[href="#/spaces"]',title:"Work in spaces",text:"Bring a group, its messages and shared work together."},{at:".cx-final .go",title:"Start a message",text:"Choose a person and review your message before sending."}],
    "contacts":[{at:"[data-contact-search]",title:"Find a contact",text:"Search people you have saved."},{at:'[data-contact="stale"]',title:"Keep in touch",text:"See contacts due for a check-in."},{at:'[data-contact="add"]',title:"Add a person",text:"Save someone you want to remember."}],
    "connections":[{at:'[data-cxp-status="incoming"]',title:"Review requests",text:"Accept only people you recognize."}],
    "spaces":[{at:'[data-cxp="create-space"]',title:"Make a shared space",text:"Keep a group's conversations in one place."}],
    "calls":[{at:'.cxp-bottom .go',title:"Start with a person",text:"Find a contact, then open their conversation to call."}],
    "email":[{at:".ec-account",title:"Connect your inbox",text:"Add an account before syncing messages."},{at:'[data-filter="followup"]',title:"Find follow ups",text:"See messages that may need a reply."}],
    "care":[{at:'[data-go="care/business"]',title:"Choose a business",text:"Switch the workspace whose customer queue you see."},{at:'[data-kind="escalations"]',title:"Review escalations",text:"See conversations that need a person."}],
    "me":[{at:'.cm-profile a[href="#/steer-id"]',title:"Share your ID",text:"Let people find your public STEER profile."},{at:'.cm-row[href="#/me/ai"]',title:"Shape your AI",text:"Choose models, memory and connected tools."}],
    "me/security":[{at:'.cm-btn[href="#/me/security/keys"]',title:"Create an API key",text:"Make a key for your own integrations."}],
    "me/services":[{at:'.cm-row[href="#/me/services/telegram"]',title:"Link Telegram",text:"Connect Telegram after reviewing its permissions."}]
  };
  for(const [route,own] of Object.entries(tips)){
    const screen=window.K.routes.find(r=>r.pattern===route);
    if(screen) screen.tips=own;
  }
})();
