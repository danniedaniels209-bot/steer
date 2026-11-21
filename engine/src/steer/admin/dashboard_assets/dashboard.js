(() => {
  'use strict';

  const state = {
    token: null,
    adminId: '',
    page: 'overview',
    selectedUserId: null,
    featureUserId: '',
    userQuery: '',
    userStatus: '',
    devicePlatform: '',
    deviceVersion: '',
    deviceActiveDays: '',
    deviceOutdated: false,
    releasePlatform: '',
    releaseChannel: '',
    auditAction: '',
    auditLimit: '100',
  };

  const $ = (id) => document.getElementById(id);
  const loginSection = $('login');
  const appShell = $('app');
  const signInForm = $('sign-in');
  const loginError = $('login-error');
  const pageTitle = $('page-title');
  const pageNote = $('page-note');
  const noticeEl = $('notice');
  const contentEl = $('content');
  const refreshBtn = $('refresh');
  const signOutBtn = $('sign-out');
  const confirmDialog = $('confirmation');
  const confirmTitle = $('confirm-title');
  const confirmNote = $('confirm-note');
  const reasonLabel = $('reason-label');
  const reasonInput = $('reason');
  const confirmActionBtn = $('confirm-action');
  const publishingDialog = $('publishing');

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') node.className = String(v);
        else if (k === 'text') node.textContent = String(v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'checked') node.checked = Boolean(v);
        else if (k === 'disabled') node.disabled = Boolean(v);
        else if (k === 'value') node.value = String(v);
        else node.setAttribute(k, String(v));
      }
    }
    for (const child of children.flat()) {
      if (child === undefined || child === null || child === false) continue;
      node.append(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
    }
    return node;
  }

  function showNotice(text, isError = false) {
    if (!text) {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
      return;
    }
    noticeEl.textContent = text;
    noticeEl.hidden = false;
    noticeEl.className = isError ? 'notice error' : 'notice';
  }

  function formatTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  async function api(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const multipart = opts.body instanceof FormData;
    if (opts.body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? (multipart ? opts.body : JSON.stringify(opts.body)) : undefined,
      credentials: 'omit',
      cache: 'no-store',
    });
    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { detail: text };
      }
    }
    if (!res.ok) {
      if (res.status === 401 && state.token) {
        signOut('Your administrator session ended. Sign in again.');
      }
      const msg = (data && (data.detail || data.message)) || `Request failed (${res.status})`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return data;
  }

  function askConfirm({ title, note, confirmLabel = 'Confirm', askReason = false, danger = false }) {
    return new Promise((resolve) => {
      confirmTitle.textContent = title;
      confirmNote.textContent = note;
      confirmActionBtn.textContent = confirmLabel;
      confirmActionBtn.className = danger ? 'primary danger' : 'primary';
      reasonLabel.hidden = !askReason;
      reasonInput.value = '';
      const done = () => {
        confirmDialog.removeEventListener('close', done);
        if (confirmDialog.returnValue === 'confirm') {
          resolve({ confirmed: true, reason: reasonInput.value.trim() });
        } else {
          resolve({ confirmed: false, reason: '' });
        }
      };
      confirmDialog.addEventListener('close', done);
      confirmDialog.showModal();
    });
  }

  function setBusy(busy) {
    contentEl.setAttribute('aria-busy', busy ? 'true' : 'false');
    refreshBtn.disabled = busy;
  }

  function renderEmpty(title, body) {
    return el('div', { class: 'empty' }, el('h2', { text: title }), el('p', { text: body }));
  }

  function statusBadge(text, attention = false) {
    return el('span', { class: attention ? 'status attention' : 'status', text });
  }

  function signOut(message = '') {
    state.token = null;
    state.adminId = '';
    state.selectedUserId = null;
    appShell.hidden = true;
    loginSection.hidden = false;
    $('password').value = '';
    loginError.textContent = message;
    showNotice('');
  }

  function setNavActive(page) {
    document.querySelectorAll('.sidebar nav button').forEach((btn) => {
      const target = btn.getAttribute('data-page');
      if (target === page) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  function go(page) {
    state.page = page;
    if (page !== 'user-detail') state.selectedUserId = null;
    setNavActive(page === 'user-detail' ? 'users' : page);
    showNotice('');
    void renderCurrentPage();
  }

  async function renderOverview() {
    pageTitle.textContent = 'Overview';
    pageNote.textContent = 'Account totals, active phones, app versions, and offline allowance. Account metadata only — never private content or keys.';
    const [stats, settings] = await Promise.all([api('/v1/admin/stats'), api('/v1/admin/settings')]);

    const active = stats.active_users || {};
    const cards = el(
      'div',
      { class: 'cards' },
      el('div', { class: 'card' }, el('span', { class: 'label', text: 'Users' }), el('strong', { class: 'value', text: stats.users ?? 0 }), el('span', { class: 'small', text: `${stats.suspended ?? 0} suspended` })),
      el('div', { class: 'card' }, el('span', { class: 'label', text: 'Phones' }), el('strong', { class: 'value', text: stats.devices ?? 0 }), el('span', { class: 'small', text: `${stats.online_now ?? 0} online in last 5 min` })),
      el('div', { class: 'card' }, el('span', { class: 'label', text: 'Active users (today)' }), el('strong', { class: 'value', text: active.today ?? 0 }), el('span', { class: 'small', text: `${active['7d'] ?? 0} in 7d · ${active['30d'] ?? 0} in 30d` })),
      el('div', { class: 'card' }, el('span', { class: 'label', text: 'Outdated phones' }), el('strong', { class: 'value', text: stats.outdated_devices ?? 0 }), el('span', { class: 'small', text: 'Below minimum supported version' })),
    );

    const versions = stats.devices_by_version || [];
    const versionPanel = el(
      'section',
      { class: 'panel' },
      el('h2', { text: 'Phones by app version' }),
      versions.length === 0
        ? el('p', { class: 'muted', text: 'No registered phones yet.' })
        : el(
            'div',
            { class: 'table-wrap' },
            el(
              'table',
              null,
              el('thead', null, el('tr', null, el('th', { text: 'Platform' }), el('th', { text: 'App version' }), el('th', { text: 'Phones' }))),
              el(
                'tbody',
                null,
                versions.map((v) =>
                  el('tr', null, el('td', { text: v.platform || '—' }), el('td', { class: 'mono', text: v.app_version || '—' }), el('td', { text: v.devices ?? 0 })),
                ),
              ),
            ),
          ),
    );

    const daysInput = el('input', { type: 'number', min: '1', max: '90', value: String(settings.max_offline_days ?? 7) });
    const saveLeaseBtn = el('button', {
      class: 'primary',
      type: 'button',
      text: 'Save offline limit',
      onclick: async () => {
        const days = Number.parseInt(daysInput.value, 10);
        if (!Number.isInteger(days) || days < 1 || days > 90) {
          showNotice('Enter a whole number between 1 and 90 days.', true);
          return;
        }
        const ok = await askConfirm({
          title: 'Change offline allowance?',
          note: `Phones will be allowed up to ${days} day(s) offline after their next online check-in.`,
          confirmLabel: 'Save limit',
        });
        if (!ok.confirmed) return;
        try {
          const out = await api('/v1/admin/settings', { method: 'PUT', body: { max_offline_days: days } });
          showNotice(`Offline limit saved: ${out.max_offline_days} day(s).`);
        } catch (err) {
          showNotice(err.message, true);
        }
      },
    });

    const leasePanel = el(
      'section',
      { class: 'panel' },
      el('h2', { text: 'Offline check-in limit' }),
      el('p', { class: 'muted', text: 'How many days an activated phone may operate offline before requiring an online check-in (1 to 90 days).' }),
      el('div', { class: 'toolbar' }, el('label', null, 'Maximum offline days', daysInput), saveLeaseBtn),
    );

    contentEl.replaceChildren(cards, versionPanel, leasePanel);
  }

  async function renderUsers() {
    pageTitle.textContent = 'People';
    pageNote.textContent = 'Account IDs, @handles, emails, statuses, and registered phones. No private messages, memories, documents, or keys are shown.';

    const qInput = el('input', { type: 'search', placeholder: 'Search Account ID, @handle, email, or name', value: state.userQuery });
    const statusSel = el(
      'select',
      null,
      el('option', { value: '', text: 'All statuses' }),
      el('option', { value: 'active', text: 'Active' }),
      el('option', { value: 'suspended', text: 'Suspended' }),
    );
    statusSel.value = state.userStatus;

    const searchBtn = el('button', {
      class: 'primary',
      type: 'submit',
      text: 'Filter',
    });

    const toolbar = el(
      'form',
      {
        class: 'toolbar',
        onsubmit: (e) => {
          e.preventDefault();
          state.userQuery = qInput.value.trim();
          state.userStatus = statusSel.value;
          void renderCurrentPage();
        },
      },
      el('label', null, 'Search accounts', qInput),
      el('label', null, 'Account status', statusSel),
      searchBtn,
    );

    const params = new URLSearchParams();
    if (state.userQuery) params.set('q', state.userQuery);
    if (state.userStatus) params.set('status', state.userStatus);
    const qs = params.toString();
    const users = await api(`/v1/admin/users${qs ? `?${qs}` : ''}`);

    if (!users.length) {
      contentEl.replaceChildren(toolbar, renderEmpty('No accounts match', 'Adjust your search or status filter.'));
      return;
    }

    const table = el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        null,
        el(
          'thead',
          null,
          el(
            'tr',
            null,
            el('th', { text: 'Account ID' }),
            el('th', { text: '@handle' }),
            el('th', { text: 'Email' }),
            el('th', { text: 'Status' }),
            el('th', { text: 'Phones' }),
            el('th', { text: 'Last active' }),
            el('th', { text: 'Actions' }),
          ),
        ),
        el(
          'tbody',
          null,
          users.map((u) =>
            el(
              'tr',
              null,
              el('td', null, el('span', { class: 'mono', text: u.id }), u.is_admin ? el('span', { class: 'small', text: 'Administrator' }) : null),
              el('td', { text: u.handle ? `@${u.handle.replace(/^@/, '')}` : '—' }),
              el('td', null, el('span', { text: u.email || '—' }), u.display_name ? el('span', { class: 'small', text: u.display_name }) : null),
              el('td', null, statusBadge(u.status === 'suspended' ? 'Suspended' : 'Active', u.status === 'suspended')),
              el('td', { text: u.device_count ?? 0 }),
              el('td', { text: formatTime(u.last_active) }),
              el(
                'td',
                null,
                el('button', {
                  type: 'button',
                  text: 'Inspect',
                  onclick: () => {
                    state.selectedUserId = u.id;
                    state.page = 'user-detail';
                    void renderCurrentPage();
                  },
                }),
              ),
            ),
          ),
        ),
      ),
    );

    contentEl.replaceChildren(toolbar, table);
  }

  async function renderUserDetail() {
    const uid = state.selectedUserId;
    if (!uid) {
      go('users');
      return;
    }
    const detail = await api(`/v1/admin/users/${encodeURIComponent(uid)}`);
    pageTitle.textContent = detail.handle ? `@${detail.handle.replace(/^@/, '')}` : detail.email || detail.id;
    pageNote.textContent = 'Account details, registered phones, and audited administrative actions.';

    const backBtn = el('button', { type: 'button', text: '← Back to people', onclick: () => go('users') });
    const isSuspended = detail.status === 'suspended';

    const suspendBtn = el('button', {
      type: 'button',
      class: isSuspended ? 'primary' : 'danger',
      disabled: detail.is_admin,
      text: isSuspended ? 'Unsuspend account' : 'Suspend account',
      onclick: async () => {
        const res = await askConfirm({
          title: isSuspended ? 'Unsuspend this account?' : 'Suspend this account?',
          note: isSuspended
            ? `Account ${detail.id} (${detail.email}) will be allowed to sign in again.`
            : `Account ${detail.id} (${detail.email}) will be blocked immediately and signed out of every phone.`,
          confirmLabel: isSuspended ? 'Unsuspend' : 'Suspend account',
          askReason: !isSuspended,
          danger: !isSuspended,
        });
        if (!res.confirmed) return;
        try {
          await api(`/v1/admin/users/${encodeURIComponent(uid)}/${isSuspended ? 'unsuspend' : 'suspend'}`, {
            method: 'POST',
            body: isSuspended ? undefined : { reason: res.reason },
          });
          showNotice(isSuspended ? 'Account unsuspended.' : 'Account suspended and all phones signed out.');
          await renderCurrentPage();
        } catch (err) {
          showNotice(err.message, true);
        }
      },
    });

    const signOutAllBtn = el('button', {
      type: 'button',
      class: 'danger',
      text: 'Sign out everywhere',
      onclick: async () => {
        const res = await askConfirm({
          title: 'Sign user out everywhere?',
          note: `Ends all active sessions, device keys, and nearby identities for ${detail.email || detail.id}.`,
          confirmLabel: 'Sign out everywhere',
          danger: true,
        });
        if (!res.confirmed) return;
        try {
          const out = await api(`/v1/admin/users/${encodeURIComponent(uid)}/sign-out-all`, { method: 'POST' });
          showNotice(`Signed out everywhere (${out.sessions ?? 0} sessions, ${out.nearby_devices ?? 0} nearby keys revoked).`);
          await renderCurrentPage();
        } catch (err) {
          showNotice(err.message, true);
        }
      },
    });

    const switchesBtn = el('button', {
      type: 'button',
      text: 'User feature switches',
      onclick: () => {
        state.featureUserId = uid;
        go('features');
      },
    });

    const summaryPanel = el(
      'section',
      { class: 'panel' },
      el('div', { class: 'actions mb-18' }, backBtn, suspendBtn, signOutAllBtn, switchesBtn),
      el(
        'dl',
        { class: 'summary' },
        el('div', null, el('dt', { text: 'Account ID (system)' }), el('dd', { class: 'mono', text: detail.id })),
        el('div', null, el('dt', { text: '@handle (user-given)' }), el('dd', { text: detail.handle ? `@${detail.handle.replace(/^@/, '')}` : '—' })),
        el('div', null, el('dt', { text: 'Email' }), el('dd', { text: detail.email || '—' })),
        el('div', null, el('dt', { text: 'Status' }), el('dd', null, statusBadge(isSuspended ? 'Suspended' : 'Active', isSuspended))),
        el('div', null, el('dt', { text: 'Last active' }), el('dd', { text: formatTime(detail.last_active) })),
        el('div', null, el('dt', { text: 'Created' }), el('dd', { text: formatTime(detail.created_at) })),
        isSuspended ? el('div', null, el('dt', { text: 'Suspension reason' }), el('dd', { text: detail.suspended_reason || '—' })) : null,
      ),
    );

    const devices = detail.devices || [];
    const devicesPanel = el(
      'section',
      { class: 'panel' },
      el('h2', { text: `Phones (${devices.length})` }),
      devices.length === 0
        ? el('p', { class: 'muted', text: 'This user has no registered phones yet.' })
        : buildDevicesTable(devices, false),
    );

    const history = detail.admin_history || [];
    const historyPanel = el(
      'section',
      { class: 'panel' },
      el('h2', { text: 'Admin history for this account' }),
      history.length === 0
        ? el('p', { class: 'muted', text: 'No administrative actions recorded for this account.' })
        : buildAuditTable(history),
    );

    contentEl.replaceChildren(summaryPanel, devicesPanel, historyPanel);
  }

  function buildDevicesTable(devices, showUserColumn) {
    return el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        null,
        el(
          'thead',
          null,
          el(
            'tr',
            null,
            el('th', { text: 'Device ID / Install ID' }),
            showUserColumn ? el('th', { text: 'Account ID' }) : null,
            el('th', { text: 'Model & OS' }),
            el('th', { text: 'App version' }),
            el('th', { text: 'Last seen' }),
            el('th', { text: 'Status' }),
            el('th', { text: 'Action' }),
          ),
        ),
        el(
          'tbody',
          null,
          devices.map((d) =>
            el(
              'tr',
              null,
              el(
                'td',
                null,
                el('span', { class: 'mono', text: d.id }),
                el('span', { class: 'small mono', text: `Install: ${d.install_id}` }),
              ),
              showUserColumn
                ? el(
                    'td',
                    null,
                    el('button', {
                      class: 'link mono',
                      type: 'button',
                      text: d.user_id,
                      onclick: () => {
                        state.selectedUserId = d.user_id;
                        state.page = 'user-detail';
                        void renderCurrentPage();
                      },
                    }),
                  )
                : null,
              el('td', null, el('span', { text: d.model || 'Unknown model' }), el('span', { class: 'small', text: `${d.platform || '—'} ${d.os_version || ''}`.trim() })),
              el('td', null, el('span', { class: 'mono', text: d.app_version || '—' }), el('span', { class: 'small mono', text: d.runtime_version ? `Runtime ${d.runtime_version}` : d.channel || '' })),
              el('td', { text: formatTime(d.last_seen) }),
              el('td', null, statusBadge(d.signed_out_at ? 'Signed out' : 'Active', Boolean(d.signed_out_at))),
              el(
                'td',
                null,
                el('button', {
                  type: 'button',
                  class: 'danger',
                  text: 'Sign out phone',
                  onclick: async () => {
                    const ok = await askConfirm({
                      title: 'Sign this phone out?',
                      note: `Device ${d.id} (${d.model || d.platform}) will lose access immediately and its nearby keys will be revoked.`,
                      confirmLabel: 'Sign out phone',
                      danger: true,
                    });
                    if (!ok.confirmed) return;
                    try {
                      const out = await api(`/v1/admin/devices/${encodeURIComponent(d.id)}/sign-out`, { method: 'POST' });
                      showNotice(`Phone signed out (${out.sessions_revoked ?? 0} sessions revoked).`);
                      await renderCurrentPage();
                    } catch (err) {
                      showNotice(err.message, true);
                    }
                  },
                }),
              ),
            ),
          ),
        ),
      ),
    );
  }

  async function renderDevices() {
    pageTitle.textContent = 'Phones';
    pageNote.textContent = 'Every registered phone install with system-assigned Device ID and Install ID, model, OS, app version, and sign-out controls.';

    const platSel = el(
      'select',
      null,
      el('option', { value: '', text: 'All platforms' }),
      el('option', { value: 'android', text: 'Android' }),
      el('option', { value: 'ios', text: 'iOS' }),
      el('option', { value: 'web', text: 'Web' }),
    );
    platSel.value = state.devicePlatform;
    const verInput = el('input', { type: 'text', placeholder: 'e.g. 1.0.0', value: state.deviceVersion });
    const daysInput = el('input', { type: 'number', min: '1', placeholder: 'e.g. 7', value: state.deviceActiveDays });
    const outSel = el(
      'select',
      null,
      el('option', { value: 'false', text: 'All phones' }),
      el('option', { value: 'true', text: 'Outdated only' }),
    );
    outSel.value = state.deviceOutdated ? 'true' : 'false';

    const toolbar = el(
      'form',
      {
        class: 'toolbar',
        onsubmit: (e) => {
          e.preventDefault();
          state.devicePlatform = platSel.value;
          state.deviceVersion = verInput.value.trim();
          state.deviceActiveDays = daysInput.value.trim();
          state.deviceOutdated = outSel.value === 'true';
          void renderCurrentPage();
        },
      },
      el('label', null, 'Platform', platSel),
      el('label', null, 'App version', verInput),
      el('label', null, 'Active days', daysInput),
      el('label', null, 'Support status', outSel),
      el('button', { class: 'primary', type: 'submit', text: 'Filter' }),
    );

    const params = new URLSearchParams();
    if (state.devicePlatform) params.set('platform', state.devicePlatform);
    if (state.deviceVersion) params.set('app_version', state.deviceVersion);
    if (state.deviceActiveDays) params.set('active_days', state.deviceActiveDays);
    if (state.deviceOutdated) params.set('outdated', 'true');
    const qs = params.toString();
    const devices = await api(`/v1/admin/devices${qs ? `?${qs}` : ''}`);

    contentEl.replaceChildren(
      toolbar,
      devices.length === 0 ? renderEmpty('No phones found', 'Phones appear here once users sign in and activate STEER.') : buildDevicesTable(devices, true),
    );
  }

  async function renderReleases() {
    pageTitle.textContent = 'App releases';
    pageNote.textContent = 'Instant update (no reinstall): sign and stage it on your PC, then roll it out here. A paired signed directive lets you roll everyone back to the built-in version. Private keys stay on your PC.';

    const platSel = el(
      'select',
      null,
      el('option', { value: '', text: 'All platforms' }),
      el('option', { value: 'android', text: 'Android' }),
      el('option', { value: 'ios', text: 'iOS' }),
    );
    platSel.value = state.releasePlatform;
    const chanInput = el('input', { type: 'text', placeholder: 'production', value: state.releaseChannel });

    const publishGuideBtn = el('button', {
      type: 'button',
      text: 'Publish or rollback guide',
      onclick: () => publishingDialog.showModal(),
    });

    const toolbar = el(
      'form',
      {
        class: 'toolbar',
        onsubmit: (e) => {
          e.preventDefault();
          state.releasePlatform = platSel.value;
          state.releaseChannel = chanInput.value.trim();
          void renderCurrentPage();
        },
      },
      el('label', null, 'Platform', platSel),
      el('label', null, 'Channel', chanInput),
      el('button', { class: 'primary', type: 'submit', text: 'Filter' }),
      publishGuideBtn,
    );

    const params = new URLSearchParams();
    if (state.releasePlatform) params.set('platform', state.releasePlatform);
    if (state.releaseChannel) params.set('channel', state.releaseChannel);
    const qs = params.toString();
    const releases = await api(`/v1/admin/updates/releases${qs ? `?${qs}` : ''}`);

    if (!releases.length) {
      contentEl.replaceChildren(
        toolbar,
        renderEmpty('No releases published yet', 'Run npm run publish-update -- --message "..." in mobile/ to stage an instant update.'),
      );
      return;
    }

    const table = el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        null,
        el(
          'thead',
          null,
          el(
            'tr',
            null,
            el('th', { text: 'Release' }),
            el('th', { text: 'Target' }),
            el('th', { text: 'Message' }),
            el('th', { text: 'Status' }),
            el('th', { text: 'Rollout' }),
            el('th', { text: 'Controls' }),
          ),
        ),
        el(
          'tbody',
          null,
          releases.map((r) => {
            const directive = r.kind === 'rollback' ? null : releases.find((candidate) => candidate.kind === 'rollback'
              && candidate.status !== 'retired' && candidate.platform === r.platform
              && candidate.runtime_version === r.runtime_version && candidate.channel === r.channel);
            const pctInput = el('input', {
              type: 'number',
              min: '0',
              max: '100',
              value: String(r.rollout_percent ?? 100),
              disabled: r.status === 'retired',
              'aria-label': `Rollout percentage for ${r.id}`,
              class: 'rollout-input',
            });
            const paused = r.status === 'paused';
            return el(
              'tr',
              null,
              el(
                'td',
                null,
                el('span', { class: 'mono', text: r.id }),
                el('span', { class: 'small', text: `${r.kind === 'rollback' ? 'Rollback directive' : 'Update'} · ${formatTime(r.created_at)}` }),
              ),
              el('td', null, el('span', { text: `${r.platform} · ${r.channel}` }), el('span', { class: 'small mono', text: `Runtime ${r.runtime_version}` })),
              el('td', { class: 'release-message', text: r.message || '—' }),
              el('td', null, statusBadge(r.status || 'active', r.status !== 'active')),
              el('td', null, el('div', { class: 'actions' }, pctInput, el('button', {
                type: 'button',
                text: 'Set %',
                disabled: r.status === 'retired',
                onclick: async () => {
                  const pct = Number.parseInt(pctInput.value, 10);
                  if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
                    showNotice('Rollout percent must be between 0 and 100.', true);
                    return;
                  }
                  const ok = await askConfirm({
                    title: 'Update rollout percentage?',
                    note: `Release ${r.id} (${r.platform}, runtime ${r.runtime_version}, channel ${r.channel}) will target ${pct}% of matching phones.${pct === 0 ? ' It will be staged and paused.' : ''}`,
                    confirmLabel: `Set to ${pct}%`,
                  });
                  if (!ok.confirmed) return;
                  try {
                    await api(`/v1/admin/updates/releases/${encodeURIComponent(r.id)}`, {
                      method: 'PATCH', body: { rollout_percent: pct, ...(r.rollout_percent === 0 && pct > 0 ? { status: 'active' } : {}) },
                    });
                    showNotice(`Rollout updated to ${pct}%.`);
                    await renderCurrentPage();
                  } catch (err) {
                    showNotice(err.message, true);
                  }
                },
              }))),
              el(
                'td',
                null,
                el(
                  'div',
                  { class: 'actions' },
                  el('button', {
                    type: 'button',
                    class: paused ? 'primary' : 'danger',
                    text: r.status === 'retired' ? 'Retired' : r.rollout_percent === 0 ? 'Staged' : paused ? 'Resume' : 'Pause',
                    disabled: r.status === 'retired' || r.rollout_percent === 0,
                    onclick: async () => {
                      const next = paused ? 'active' : 'paused';
                      const ok = await askConfirm({
                        title: paused ? 'Resume this release?' : 'Pause this release?',
                        note: paused
                          ? `Phones on ${r.platform} (${r.runtime_version}) will resume receiving this release.`
                          : 'Pausing stops new downloads while keeping already-installed copies in place. Use Roll back everyone to return matching phones to the built-in version.',
                        confirmLabel: paused ? 'Resume' : 'Pause release',
                        danger: !paused,
                      });
                      if (!ok.confirmed) return;
                      try {
                        await api(`/v1/admin/updates/releases/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { status: next } });
                        showNotice(paused ? 'Release resumed.' : 'Release paused.');
                        await renderCurrentPage();
                      } catch (err) {
                        showNotice(err.message, true);
                      }
                    },
                  }),
                  el('button', {
                    type: 'button',
                    text: r.kind === 'rollback' ? 'Signed directive' : directive ? 'Roll back everyone' : 'No signed rollback',
                    disabled: !directive,
                    onclick: async () => {
                      if (!directive) return;
                      const ok = await askConfirm({
                        title: 'Roll everyone back to the built-in version?',
                        note: `Platform: ${r.platform}\nRuntime: ${r.runtime_version}\nChannel: ${r.channel}\nCurrent release: ${r.id}\nSigned rollback: ${directive.id}\nAudience: 100% of matching phones. Active instant updates for this runtime will be paused.`,
                        confirmLabel: 'Roll everyone back', danger: true,
                      });
                      if (!ok.confirmed) return;
                      try {
                        await api(`/v1/admin/updates/releases/${encodeURIComponent(directive.id)}`, {
                          method: 'PATCH', body: { status: 'active', rollout_percent: 100 },
                        });
                        showNotice('Signed rollback activated for all matching phones.');
                        await renderCurrentPage();
                      } catch (err) { showNotice(err.message, true); }
                    },
                  }),
                ),
              ),
            );
          }),
        ),
      ),
    );

    contentEl.replaceChildren(toolbar, table);
  }

  async function renderPolicies() {
    pageTitle.textContent = 'Version policy';
    pageNote.textContent = 'New app version (reinstall): announce a version and HTTPS download link. Every older installed app locks until updated. Share the new build through Google Drive or your app store.';

    const policies = await api('/v1/admin/dashboard/policies');

    const platSel = el('select', null, el('option', { value: 'android', text: 'Android' }), el('option', { value: 'ios', text: 'iOS' }), el('option', { value: 'web', text: 'Web' }));
    const chanIn = el('input', { type: 'text', value: 'production', required: 'true' });
    const versionIn = el('input', { type: 'text', placeholder: 'e.g. 1.1.0', required: 'true' });
    const urlIn = el('input', { type: 'url', placeholder: 'https://drive.google.com/file/d/.../view?usp=sharing', required: 'true' });
    const msgIn = el('input', { type: 'text', placeholder: 'Short message shown to users who need to update', maxlength: '300' });

    const form = el(
      'form',
      {
        class: 'panel',
        onsubmit: async (e) => {
          e.preventDefault();
          const version = versionIn.value.trim();
          const link = urlIn.value.trim();
          if (!/^\d{1,4}(\.\d{1,4}){0,3}$/.test(version)) return showNotice('Use a version like 1.1.0.', true);
          try { if (new URL(link).protocol !== 'https:') throw new Error('HTTPS required'); }
          catch { return showNotice('Enter a complete HTTPS download link.', true); }
          const body = {
            platform: platSel.value,
            channel: chanIn.value.trim() || 'production',
            min_supported_version: version,
            latest_version: version,
            store_url: link,
            message: msgIn.value.trim(),
          };
          const ok = await askConfirm({
            title: 'Announce new app version?',
            note: `Every phone below ${version} will be locked until it installs this version.\nPlatform: ${body.platform}\nChannel: ${body.channel}\nDownload link: ${body.store_url}\nMessage: ${body.message || 'None'}`,
            confirmLabel: 'Announce version',
          });
          if (!ok.confirmed) return;
          try {
            await api('/v1/admin/app-versions', { method: 'PUT', body });
            showNotice(`Saved version policy for ${body.platform} (${body.channel}).`);
            await renderCurrentPage();
          } catch (err) {
            showNotice(err.message, true);
          }
        },
      },
      el('h2', { text: 'Announce new app version' }),
      el(
        'div',
        { class: 'form-grid' },
        el('label', null, 'Platform', platSel),
        el('label', null, 'Channel', chanIn),
        el('label', null, 'New version number', versionIn),
        el('label', { class: 'wide' }, 'Download link (HTTPS only)', urlIn),
        el('label', { class: 'wide' }, 'Message to users', msgIn),
      ),
      el('div', { class: 'actions mt-20' }, el('button', { class: 'primary', type: 'submit', text: 'Announce new version' })),
    );

    const listPanel = el(
      'section',
      { class: 'panel' },
      el('h2', { text: 'Active policies' }),
      policies.length === 0
        ? el('p', { class: 'muted', text: 'No platform version policies set yet. All versions are currently allowed.' })
        : el(
            'div',
            { class: 'table-wrap' },
            el(
              'table',
              null,
              el('thead', null, el('tr', null, el('th', { text: 'Platform / channel' }), el('th', { text: 'Min supported' }), el('th', { text: 'Latest' }), el('th', { text: 'Store link' }), el('th', { text: 'Updated' }))),
              el(
                'tbody',
                null,
                policies.map((p) =>
                  el(
                    'tr',
                    null,
                    el('td', { text: `${p.platform} · ${p.channel}` }),
                    el('td', { class: 'mono', text: p.min_supported_version || '0.0.0' }),
                    el('td', { class: 'mono', text: p.latest_version || '—' }),
                    el('td', { class: 'mono', text: p.store_url || '—' }),
                    el('td', { text: formatTime(p.updated_at) }),
                  ),
                ),
              ),
            ),
          ),
    );

    contentEl.replaceChildren(listPanel, form);
  }

  async function renderFeatures() {
    pageTitle.textContent = 'Feature switches';
    pageNote.textContent = state.featureUserId
      ? `Editing per-user overrides for Account ID ${state.featureUserId}. Clear scope to return to global defaults.`
      : 'Turn app areas on or off globally, or enter an Account ID to override switches for one user. Every change is audited.';

    const userIn = el('input', { type: 'text', placeholder: 'Optional Account ID for per-user overrides', value: state.featureUserId });
    const scopeForm = el(
      'form',
      {
        class: 'toolbar',
        onsubmit: (e) => {
          e.preventDefault();
          state.featureUserId = userIn.value.trim();
          void renderCurrentPage();
        },
      },
      el('label', null, 'Scope (blank = all users)', userIn),
      el('button', { class: 'primary', type: 'submit', text: 'Load scope' }),
      state.featureUserId
        ? el('button', {
            type: 'button',
            text: 'Back to global',
            onclick: () => {
              state.featureUserId = '';
              void renderCurrentPage();
            },
          })
        : null,
    );

    const qs = state.featureUserId ? `?user_id=${encodeURIComponent(state.featureUserId)}` : '';
    const payload = await api(`/v1/admin/features${qs}`);
    const rows = payload.features || [];
    const scopedUser = payload.user_id || null;

    const list = el(
      'section',
      { class: 'panel' },
      el('h2', { text: scopedUser ? `Overrides for ${scopedUser}` : 'Global feature switches' }),
      rows.map((row) => {
        const sel = el('select', { 'aria-label': `Switch for ${row.label}` });
        if (scopedUser) {
          sel.append(
            el('option', { value: 'inherit', text: `Inherit global (${row.global_enabled ? 'On' : 'Off'})` }),
            el('option', { value: 'true', text: 'On for this user' }),
            el('option', { value: 'false', text: 'Off for this user' }),
          );
          sel.value = row.user_enabled === null || row.user_enabled === undefined ? 'inherit' : String(row.user_enabled);
        } else {
          sel.append(el('option', { value: 'true', text: 'On for everyone' }), el('option', { value: 'false', text: 'Off for everyone' }));
          sel.value = String(Boolean(row.global_enabled));
        }

        const saveBtn = el('button', {
          type: 'button',
          class: 'primary',
          text: 'Save',
          onclick: async () => {
            const nextVal = sel.value === 'inherit' ? null : sel.value === 'true';
            if (!scopedUser && nextVal === false) {
              const ok = await askConfirm({
                title: `Turn off ${row.label} globally?`,
                note: `This hides ${row.label} for all users without an explicit user override.`,
                confirmLabel: `Turn off ${row.label}`,
                danger: true,
              });
              if (!ok.confirmed) return;
            }
            try {
              await api('/v1/admin/features', {
                method: 'PUT',
                body: { key: row.key, enabled: nextVal, user_id: scopedUser },
              });
              showNotice(`Updated ${row.label}${scopedUser ? ` for ${scopedUser}` : ' globally'}.`);
              await renderCurrentPage();
            } catch (err) {
              showNotice(err.message, true);
            }
          },
        });

        return el(
          'div',
          { class: 'feature-row' },
          el(
            'div',
            null,
            el('strong', { text: row.label }),
            el('span', { class: 'small mono', text: `${row.key} · Effective: ${row.enabled ? 'On' : 'Off'}` }),
          ),
          sel,
          saveBtn,
        );
      }),
    );

    contentEl.replaceChildren(scopeForm, list);
  }

  function buildAuditTable(entries) {
    return el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        null,
        el('thead', null, el('tr', null, el('th', { text: 'Time' }), el('th', { text: 'Action' }), el('th', { text: 'Admin' }), el('th', { text: 'Target' }), el('th', { text: 'Metadata' }))),
        el(
          'tbody',
          null,
          entries.map((a) => {
            const meta = a.detail && Object.keys(a.detail).length ? JSON.stringify(a.detail) : '—';
            return el(
              'tr',
              null,
              el('td', { text: formatTime(a.at) }),
              el('td', null, statusBadge(a.action, a.action.includes('suspend') || a.action.includes('sign_out'))),
              el('td', { class: 'mono', text: a.admin_id || '—' }),
              el('td', { class: 'mono', text: [a.target_type, a.target_id].filter(Boolean).join(': ') || '—' }),
              el('td', { class: 'mono', text: meta }),
            );
          }),
        ),
      ),
    );
  }

  async function renderAudit() {
    pageTitle.textContent = 'Audit log';
    pageNote.textContent = 'Every administrative read and write recorded with sanitized metadata only.';

    const actions = [
      '',
      'user.suspend',
      'user.unsuspend',
      'user.sign_out_all',
      'device.sign_out',
      'feature.set',
      'feature.reset',
      'update.publish',
      'update.change',
      'app.version_policy',
      'settings.max_offline_days',
      'admin.view',
    ];
    const actionSel = el(
      'select',
      null,
      actions.map((a) => el('option', { value: a, text: a || 'All actions' })),
    );
    actionSel.value = state.auditAction;

    const limitSel = el(
      'select',
      null,
      ['50', '100', '250', '500'].map((n) => el('option', { value: n, text: `Last ${n}` })),
    );
    limitSel.value = state.auditLimit;

    const toolbar = el(
      'form',
      {
        class: 'toolbar',
        onsubmit: (e) => {
          e.preventDefault();
          state.auditAction = actionSel.value;
          state.auditLimit = limitSel.value;
          void renderCurrentPage();
        },
      },
      el('label', null, 'Action filter', actionSel),
      el('label', null, 'Rows', limitSel),
      el('button', { class: 'primary', type: 'submit', text: 'Filter' }),
    );

    const params = new URLSearchParams({ limit: state.auditLimit });
    if (state.auditAction) params.set('action', state.auditAction);
    const entries = await api(`/v1/admin/audit?${params.toString()}`);

    contentEl.replaceChildren(
      toolbar,
      entries.length === 0 ? renderEmpty('No audit entries', 'Administrative actions appear here automatically.') : buildAuditTable(entries),
    );
  }

  async function renderCurrentPage() {
    if (!state.token) return;
    setBusy(true);
    try {
      if (state.page === 'overview') await renderOverview();
      else if (state.page === 'users') await renderUsers();
      else if (state.page === 'user-detail') await renderUserDetail();
      else if (state.page === 'devices') await renderDevices();
      else if (state.page === 'releases') await renderReleases();
      else if (state.page === 'policies') await renderPolicies();
      else if (state.page === 'features') await renderFeatures();
      else if (state.page === 'audit') await renderAudit();
    } catch (err) {
      contentEl.replaceChildren(renderEmpty('Could not load view', err.message || 'Check your connection and try refreshing.'));
    } finally {
      setBusy(false);
    }
  }

  signInForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.textContent = '';
    const email = $('email').value.trim();
    const password = $('password').value;
    if (!email || !password) {
      loginError.textContent = 'Enter your email and password.';
      return;
    }
    const submitBtn = signInForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      const login = await api('/v1/auth/login', { method: 'POST', body: { email, password } });
      state.token = login.access_token;
      const me = await api('/v1/admin/me');
      state.adminId = me.user_id || '';
      loginSection.hidden = true;
      appShell.hidden = false;
      go('overview');
    } catch (err) {
      state.token = null;
      const msg = String(err.message || '');
      loginError.textContent = msg.includes('admins only') ? 'This account does not have administrator access.' : msg || 'Sign-in failed.';
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.querySelectorAll('.sidebar nav button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-page');
      if (target) go(target);
    });
  });

  refreshBtn.addEventListener('click', () => void renderCurrentPage());
  signOutBtn.addEventListener('click', () => signOut('Signed out.'));
})();
