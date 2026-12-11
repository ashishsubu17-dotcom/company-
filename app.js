// ==========================================================================
// WORKGRID STATE VARIABLES & GLOBALS
// ==========================================================================
let currentUser = null;
let currentDate = new Date();
let drawing = false;
let currentTool = 'pen';
let boardReady = false;
let inboxTab = 'received';
let taskFilter = 'all';
let activeProjectIndex = -1;
let activeTaskIndex = -1;

const defaultWorkflows = [
    { name: 'Daily standup digest', active: true },
    { name: 'Auto-assign new tasks', active: true },
    { name: 'Overdue alerts', active: false },
    { name: 'Weekly sprint reports', active: true },
    { name: 'Instant chat notifications', active: true }
];

// ==========================================================================
// UTILITY & STORAGE FUNCTIONS
// ==========================================================================
function getUsers() {
    return JSON.parse(localStorage.getItem('workgridUsers')) || JSON.parse(localStorage.getItem('nextegixUsers')) || {};
}

function saveUsers(users) {
    localStorage.setItem('workgridUsers', JSON.stringify(users));
}

function getCompanyKey(key) {
    let company = (currentUser && currentUser.company) ? currentUser.company : 'Default Company';
    return `workgridData_${company.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${key}`;
}

function getCompanyData(key, fallback) {
    let storageKey = getCompanyKey(key);
    let stored = localStorage.getItem(storageKey);
    return stored ? JSON.parse(stored) : fallback;
}

function saveCompanyData(key, data) {
    let storageKey = getCompanyKey(key);
    localStorage.setItem(storageKey, JSON.stringify(data));
}

function isTaskForUser(task, user) {
    if (!task || !user) return false;
    if (task.memberEmail && user.email && task.memberEmail.toLowerCase() === user.email.toLowerCase()) {
        return true;
    }
    if (task.member) {
        let tm = task.member.toLowerCase().trim();
        let un = (user.name || '').toLowerCase().trim();
        let ue = (user.email || '').toLowerCase().trim();
        if (tm === un || tm === ue || tm.includes(un) || un.includes(tm)) {
            return true;
        }
        let tmFirst = tm.split(' ')[0];
        let unFirst = un.split(' ')[0];
        if (tmFirst && unFirst && tmFirst === unFirst && tmFirst.length >= 2) {
            return true;
        }
    }
    return false;
}

function syncCompanyWorkspaceData() {
    if (!currentUser) return;
    
    // Sync shared company arrays across all users in the same company
    currentUser.projects = getCompanyData('projects', currentUser.projects || []);
    currentUser.tasks = getCompanyData('tasks', currentUser.tasks || []);
    currentUser.members = getCompanyData('members', currentUser.members || []);
    currentUser.events = getCompanyData('events', currentUser.events || []);
    currentUser.files = getCompanyData('files', currentUser.files || []);
    currentUser.folders = getCompanyData('folders', currentUser.folders || ["Designs", "Specs", "Reports"]);

    // Ensure current user is present in company members
    if (!currentUser.members.some(m => m.email && m.email.toLowerCase() === currentUser.email.toLowerCase())) {
        currentUser.members.push({
            name: currentUser.name,
            work: currentUser.role || 'Member',
            email: currentUser.email,
            photo: currentUser.photo || ''
        });
        saveCompanyData('members', currentUser.members);
    }
}

function saveCurrentData() {
    if (!currentUser) return;
    
    // Save shared company arrays
    saveCompanyData('projects', currentUser.projects || []);
    saveCompanyData('tasks', currentUser.tasks || []);
    saveCompanyData('members', currentUser.members || []);
    saveCompanyData('events', currentUser.events || []);
    saveCompanyData('files', currentUser.files || []);
    saveCompanyData('folders', currentUser.folders || []);
    
    // Save user specific data
    let users = getUsers();
    users[currentUser.email] = currentUser;
    saveUsers(users);
}

function showPopup(msg) {
    let popup = document.getElementById('popupBox');
    if (popup) {
        popup.innerText = msg;
        popup.style.display = 'block';
        setTimeout(() => popup.style.display = 'none', 3000);
    }
}

function hideAll() {
    document.getElementById('home').style.display = 'none';
    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('signupPage').style.display = 'none';
    document.getElementById('dashboard').style.display = 'none';
}

function goHome() {
    hideAll();
    document.getElementById('home').style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showLogin() {
    hideAll();
    document.getElementById('loginPage').style.display = 'flex';
    renderStoredAccountsList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderStoredAccountsList() {
    let container = document.getElementById('loginEmailSuggestions');
    let creds = JSON.parse(localStorage.getItem("workgridStoredCredentials")) || {};
    let users = getUsers();
    let emails = Object.keys(users);

    if (!container) return;
    if (emails.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.innerHTML = '<div style="font-size:10px; font-weight:700; color:var(--purple); padding:6px 10px; border-bottom:1px solid var(--line); background:rgba(0,0,0,0.3);">🔑 SAVED MEMBER ACCOUNTS (CLICK TO AUTOFILL EMAIL & PASSWORD)</div>';
    emails.forEach(e => {
        let u = users[e];
        let p = creds[e] || u.password || '';
        container.innerHTML += `
            <div class="suggestion-item" onclick="selectStoredAccount('${e}', '${p.replace(/'/g, "\\'")}')" style="padding:8px 12px; cursor:pointer; font-size:12px; display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.05);">
                <span>👤 <strong>${u.name || e}</strong> (${u.role || 'Member'}) — ${e}</span>
                <span style="font-size:10px; background:rgba(16,185,129,0.2); color:var(--green); padding:2px 8px; border-radius:8px; font-weight:700;">${u.company || 'WorkGrid'}</span>
            </div>
        `;
    });
    container.style.display = 'block';
}

function selectStoredAccount(email, pass) {
    let emailInput = document.getElementById('loginEmail');
    let passInput = document.getElementById('loginPassword');
    if (emailInput) emailInput.value = email;
    if (passInput) passInput.value = pass;
    showPopup(`Selected saved account: ${email}`);
}

function isValidName(name) {
    return /^[A-Za-z\s'\-]+$/.test(name);
}

function togglePasswordVisibility(inputId, el) {
    let input = document.getElementById(inputId);
    if (!input) return;
    if (input.type === 'password') {
        input.type = 'text';
        el.innerText = '🙈';
    } else {
        input.type = 'password';
        el.innerText = '👁️';
    }
}

function validPassword(p) {
    return /[A-Za-z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p);
}

function generateInviteCode(companyName) {
    let clean = companyName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'WG';
    let num = Math.floor(1000 + Math.random() * 9000);
    return `WG-${clean}-${num}`;
}

// ==========================================================================
// AUTHENTICATION: LOGIN & SIGNUP
// ==========================================================================
function toggleSignupFields() {
    let role = document.getElementById('signupRole').value;
    let helpText = document.getElementById('adminHelpText');
    let adminInput = document.getElementById('adminEmailInput');

    if (role === 'Team Member') {
        if (helpText) helpText.style.display = 'block';
        if (adminInput) adminInput.style.display = 'block';
    } else {
        if (helpText) helpText.style.display = 'none';
        if (adminInput) adminInput.style.display = 'none';
    }
}

function signupUser() {
    let name = document.getElementById('signupName').value.trim();
    let email = document.getElementById('signupEmail').value.trim().toLowerCase();
    let password = document.getElementById('signupPassword').value.trim();
    let role = document.getElementById('signupRole').value;
    let companyName = document.getElementById('companyName').value.trim() || 'My Company';
    let adminOrCode = document.getElementById('adminEmailInput')?.value.trim().toLowerCase();
    let error = document.getElementById('signupError');

    if (error) error.innerText = '';
    if (!name || !email || !password) {
        if (error) error.innerText = 'Please fill out all required fields.';
        return;
    }
    if (!isValidName(name)) {
        alert("Invalid Name! Please enter letters only (no numbers or special symbols).");
        if (error) error.innerText = 'Invalid Name! Please enter letters only.';
        return;
    }
    if (!validPassword(password)) {
        if (error) error.innerText = 'Password must contain a letter, number, and special character.';
        return;
    }

    let users = getUsers();
    if (users[email]) {
        if (error) error.innerText = 'Account already exists for this email. Please log in.';
        return;
    }

    let inviteCode = generateInviteCode(companyName);
    
    // If team member is joining an existing company via code, email, or company name
    if (role === 'Team Member' && adminOrCode) {
        Object.values(users).forEach(u => {
            if ((u.email && u.email.toLowerCase() === adminOrCode) ||
                (u.inviteCode && u.inviteCode.toLowerCase() === adminOrCode) ||
                (u.company && u.company.toLowerCase() === adminOrCode)) {
                companyName = u.company;
                inviteCode = u.inviteCode || inviteCode;
            }
        });
    }

    let photo = document.getElementById('signupPhoto')?.value || '';

    let newUser = {
        name,
        email,
        password,
        role,
        company: companyName,
        inviteCode: inviteCode,
        photo: photo,
        projects: [],
        tasks: [],
        members: [{ name: name, work: role, email: email, photo: photo }],
        events: [],
        files: [],
        folders: ["Designs", "Specs", "Reports"],
        inbox: [],
        sent: [],
        sheet: [],
        notifications: [],
        phone: '',
        department: '',
        skills: '',
        bio: '',
        twoFA: false,
        notifPref: true
    };

    users[email] = newUser;

    // Sync company members list in localStorage for this company
    let compKey = `workgridData_${companyName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_members`;
    let storedMembers = JSON.parse(localStorage.getItem(compKey)) || [];

    // Ensure all existing users in this company are in storedMembers
    Object.values(users).forEach(u => {
        if (u.company && u.company.toLowerCase() === companyName.toLowerCase()) {
            if (!storedMembers.some(m => m.email && m.email.toLowerCase() === u.email.toLowerCase())) {
                storedMembers.push({
                    name: u.name,
                    work: u.role || 'Member',
                    email: u.email,
                    photo: u.photo || ''
                });
            }
        }
    });

    // Ensure newUser is in storedMembers
    if (!storedMembers.some(m => m.email && m.email.toLowerCase() === email.toLowerCase())) {
        storedMembers.push({
            name: name,
            work: role,
            email: email,
            photo: photo
        });
    }

    localStorage.setItem(compKey, JSON.stringify(storedMembers));
    newUser.members = storedMembers;

    // Sync company members into all company users
    Object.values(users).forEach(u => {
        if (u.company && u.company.toLowerCase() === companyName.toLowerCase()) {
            u.members = storedMembers;
            users[u.email] = u;
        }
    });

    saveUsers(users);

    // Save initial stored credentials for auto fill
    let autocompletes = JSON.parse(localStorage.getItem("workgridAutocompletes")) || [];
    if (!autocompletes.includes(email)) autocompletes.push(email);
    localStorage.setItem("workgridAutocompletes", JSON.stringify(autocompletes));

    let creds = JSON.parse(localStorage.getItem("workgridStoredCredentials")) || {};
    creds[email] = password;
    localStorage.setItem("workgridStoredCredentials", JSON.stringify(creds));

    currentUser = newUser;
    localStorage.setItem("workgridLoggedInEmail", email);
    
    showPopup(`Account created! Joined ${companyName} (${inviteCode})`);
    openDashboard();
}

function loginUser() {
    let email = document.getElementById('loginEmail').value.trim().toLowerCase();
    let password = document.getElementById('loginPassword').value.trim();
    let error = document.getElementById('loginError');

    if (error) error.innerText = '';
    if (!email || !password) {
        if (error) error.innerText = 'Please enter email and password.';
        return;
    }

    let users = getUsers();
    let user = users[email];

    if (!user || user.password !== password) {
        if (error) error.innerText = 'Invalid email or password.';
        return;
    }

    currentUser = user;
    localStorage.setItem("workgridLoggedInEmail", email);

    // Update autocomplete list
    let autocompletes = JSON.parse(localStorage.getItem("workgridAutocompletes")) || [];
    if (!autocompletes.includes(email)) autocompletes.push(email);
    localStorage.setItem("workgridAutocompletes", JSON.stringify(autocompletes));

    let creds = JSON.parse(localStorage.getItem("workgridStoredCredentials")) || {};
    creds[email] = password;
    localStorage.setItem("workgridStoredCredentials", JSON.stringify(creds));

    showPopup("Logged in successfully!");
    openDashboard();
}

function logoutUser() {
    currentUser = null;
    localStorage.removeItem("workgridLoggedInEmail");
    goHome();
    showPopup("Logged out successfully.");
}

// ==========================================================================
// DASHBOARD NAVIGATION & OPENING
// ==========================================================================
function openDashboard() {
    hideAll();
    document.getElementById('dashboard').style.display = 'block';

    syncCompanyWorkspaceData();
    updateSidebarProfile();
    updateDashboardOverview();
    
    // Automatically render all views so data displays live
    renderProjects();
    renderTasks();
    renderMyTasks();
    renderBoardTasks();
    renderMembers();
    renderSprintReports();
    renderFiles();
    renderInbox();
    renderTeamChat();
    renderNotifications();
    renderSheet();
    renderCalendar();
    
    // Check for assigned tasks for current user and alert
    if (currentUser) {
        let assignedTasks = (currentUser.tasks || []).filter(t => isTaskForUser(t, currentUser) && t.status !== 'Completed');
        let unreadMsgs = (currentUser.inbox || []).length;
        if (assignedTasks.length > 0) {
            setTimeout(() => {
                alert(`📢 Task Notification!\n\nHello ${currentUser.name},\n\nYour Admin has assigned ${assignedTasks.length} pending task(s) to your workspace profile!\nCompany: ${currentUser.company || 'WorkGrid'} (Code: ${currentUser.inviteCode || 'N/A'})\n\nClick OK to open "My Assigned Tasks".`);
                quickOpen('my-tasks');
            }, 500);
        } else if (unreadMsgs > 0) {
            setTimeout(() => {
                showPopup(`📩 You have ${unreadMsgs} message(s) in your private inbox.`);
            }, 500);
        }
    }

    openPage('overview');
}

function openPage(pageId, element) {
    let pages = document.querySelectorAll('.page');
    pages.forEach(p => p.classList.remove('active-page'));

    let target = document.getElementById(pageId);
    if (target) target.classList.add('active-page');

    let links = document.querySelectorAll('.sidebar a');
    links.forEach(l => l.classList.remove('active'));
    if (element) element.classList.add('active');

    // Trigger specific render functions when opening tabs
    syncCompanyWorkspaceData();
    if (pageId === 'overview') updateDashboardOverview();
    if (pageId === 'projects') renderProjects();
    if (pageId === 'tasks') renderTasks();
    if (pageId === 'my-tasks') renderMyTasks();
    if (pageId === 'kanban-board') renderBoardTasks();
    if (pageId === 'members') renderMembers();
    if (pageId === 'sprint-reports') renderSprintReports();
    if (pageId === 'files') renderFiles();
    if (pageId === 'whiteboard') initBoard();
    if (pageId === 'chat') renderTeamChat();
    if (pageId === 'spreadsheet') renderSheet();
    if (pageId === 'calendar') renderCalendar();
    if (pageId === 'profile') loadUserProfile();
}

function quickOpen(pageId) {
    let link = document.querySelector(`.sidebar a[onclick*="${pageId}"]`);
    openPage(pageId, link);
}

function updateSidebarProfile() {
    if (!currentUser) return;
    let name = document.getElementById('sidebarUserName');
    let role = document.getElementById('sidebarUserRole');
    let email = document.getElementById('sidebarUserEmail');
    let comp = document.getElementById('sidebarUserCompany');
    let avatar = document.getElementById('sidebarAvatar');
    let initials = document.getElementById('sidebarInitials');

    if (name) name.innerText = currentUser.name;
    if (role) role.innerText = currentUser.role;
    if (email) email.innerText = currentUser.email;
    if (comp) comp.innerText = currentUser.company || 'My Company';

    if (avatar && initials) {
        if (currentUser.photo) {
            avatar.src = currentUser.photo;
            avatar.style.display = "block";
            initials.style.display = "none";
        } else {
            avatar.style.display = "none";
            initials.innerText = getInitial(currentUser.name);
            initials.style.display = "flex";
        }
    }
}

function getInitial(name) {
    return name ? name.charAt(0).toUpperCase() : 'U';
}

function updateDashboardOverview() {
    if (!currentUser) return;

    let welcome = document.getElementById('overviewWelcomeName');
    let welcome2 = document.getElementById('welcomeTitle');
    let subtitle = document.getElementById('companySubtitle');
    let date = document.getElementById('overviewTodayDate');

    if (welcome) welcome.innerText = "Welcome, " + currentUser.name;
    if (welcome2) welcome2.innerText = "Welcome back to " + (currentUser.company || 'WorkGrid');
    if (subtitle) subtitle.innerText = (currentUser.company || 'WorkGrid') + " Workspace • " + currentUser.role;
    if (date) date.innerText = new Date().toDateString();

    let overviewUserCompany = document.getElementById('overviewUserCompany');
    let overviewUserEmail = document.getElementById('overviewUserEmail');
    let overviewInviteCode = document.getElementById('overviewInviteCode');

    if (overviewUserCompany) overviewUserCompany.innerText = currentUser.company || 'My Company';
    if (overviewUserEmail) overviewUserEmail.innerText = currentUser.email;
    if (overviewInviteCode) overviewInviteCode.innerText = `Invite Code: ${currentUser.inviteCode || 'WG-1001'}`;

    let overviewAvatar = document.getElementById('overviewAvatar');
    let overviewInitials = document.getElementById('overviewInitials');
    if (overviewAvatar && overviewInitials) {
        if (currentUser.photo) {
            overviewAvatar.src = currentUser.photo;
            overviewAvatar.style.display = "block";
            overviewInitials.style.display = "none";
        } else {
            overviewAvatar.style.display = "none";
            overviewInitials.innerText = getInitial(currentUser.name);
            overviewInitials.style.display = "flex";
        }
    }

    let projects = currentUser.projects || [];
    let tasks = currentUser.tasks || [];
    let members = currentUser.members || [];
    let events = currentUser.events || [];

    let activeProjects = projects.filter(p => !p.archived).length;
    let todayStr = new Date().toISOString().split('T')[0];
    let overdueTasks = tasks.filter(t => t.status !== 'Completed' && t.deadline && t.deadline < todayStr).length;

    document.getElementById('projectCount').innerText = projects.length;
    document.getElementById('activeProjectsCount').innerText = activeProjects;
    document.getElementById('taskCount').innerText = tasks.filter(t => t.status !== 'Completed').length;
    document.getElementById('overdueTasksCount').innerText = overdueTasks;
    document.getElementById('eventCount').innerText = events.length;
    document.getElementById('memberCount').innerText = members.length;
    document.getElementById('onlineMembersCount').innerText = Math.max(1, members.length);

    let deadlineLog = document.getElementById('dashboardActivityLog');
    if (deadlineLog) {
        deadlineLog.innerHTML = '';
        let activeWithDeadline = tasks.filter(t => t.status !== 'Completed' && t.deadline);
        if (activeWithDeadline.length === 0) {
            deadlineLog.innerHTML = '<div style="color:var(--muted); text-align:center; padding:15px; font-style:italic;">No upcoming deadlines! All clear.</div>';
        } else {
            activeWithDeadline.sort((a, b) => a.deadline.localeCompare(b.deadline));
            activeWithDeadline.slice(0, 5).forEach(t => {
                let isOverdue = t.deadline < todayStr;
                let color = isOverdue ? 'var(--red)' : 'var(--green)';
                deadlineLog.innerHTML += `
                    <div style="border-left: 3px solid ${color}; padding-left: 10px; font-size:12px; margin-bottom:8px;">
                        <span style="font-weight:700; color:var(--text-color);">${t.title}</span>
                        <div style="color:var(--muted);">Deadline: <span style="color:${color}; font-weight:700;">${t.deadline}</span> | Assignee: ${t.member || 'Unassigned'}</div>
                    </div>
                `;
            });
        }
    }
    renderOverviewChart();
}

function renderOverviewChart() {
    let container = document.getElementById('overviewChartContainer');
    if (!container) return;

    let tasks = currentUser.tasks || [];
    let pending = tasks.filter(t => t.status === 'Pending').length;
    let progress = tasks.filter(t => t.status === 'In Progress').length;
    let completed = tasks.filter(t => t.status === 'Completed').length;
    let total = tasks.length || 1;

    let pendingPct = Math.round((pending / total) * 100);
    let progressPct = Math.round((progress / total) * 100);
    let completedPct = Math.round((completed / total) * 100);

    container.innerHTML = `
        <div style="background: var(--card); border: 1px solid var(--line); padding: 20px; border-radius: 22px;">
            <h3 style="margin-bottom: 20px; font-size: 14px; color: var(--green); font-weight: 800;">📊 Company Task Breakdown</h3>
            <div style="display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap;">
                <div style="flex: 1; min-width: 80px; background: rgba(255,255,255,0.03); border: 1px solid var(--line); padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 20px; font-weight: 800; color: var(--pink);">${pending}</div>
                    <div style="font-size: 10px; color: var(--muted); text-transform: uppercase; margin-top: 4px;">Pending</div>
                </div>
                <div style="flex: 1; min-width: 80px; background: rgba(255,255,255,0.03); border: 1px solid var(--line); padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 20px; font-weight: 800; color: var(--blue);">${progress}</div>
                    <div style="font-size: 10px; color: var(--muted); text-transform: uppercase; margin-top: 4px;">In Progress</div>
                </div>
                <div style="flex: 1; min-width: 80px; background: rgba(255,255,255,0.03); border: 1px solid var(--line); padding: 12px; border-radius: 12px; text-align: center;">
                    <div style="font-size: 20px; font-weight: 800; color: var(--green);">${completed}</div>
                    <div style="font-size: 10px; color: var(--muted); text-transform: uppercase; margin-top: 4px;">Completed</div>
                </div>
            </div>
            <div>
                <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 8px;">
                    <span style="font-weight: 600;">Overall Sprint Completion</span>
                    <span style="color: var(--green); font-weight: 700;">${completedPct}%</span>
                </div>
                <div style="height: 10px; background: rgba(255, 255, 255, 0.05); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; display: flex;">
                    <div style="width: ${pendingPct}%; background: var(--pink); height: 100%;"></div>
                    <div style="width: ${progressPct}%; background: var(--blue); height: 100%;"></div>
                    <div style="width: ${completedPct}%; background: var(--green); height: 100%;"></div>
                </div>
            </div>
        </div>
    `;
}

// ==========================================================================
// PROJECT TRACKING & AUTOMATION
// ==========================================================================
function renderProjects() {
    let list = document.getElementById('projectList');
    let taskProjSelect = document.getElementById('taskProjectSelect');
    if (!list) return;

    let projects = currentUser.projects || [];
    list.innerHTML = '';

    if (taskProjSelect) {
        taskProjSelect.innerHTML = '<option value="General">General Project</option>';
        projects.forEach(p => {
            taskProjSelect.innerHTML += `<option value="${p.name}">${p.name}</option>`;
        });
    }

    if (projects.length === 0) {
        list.innerHTML = '<div class="item-card" style="grid-column: 1 / -1; text-align:center;"><h3>No projects added yet</h3><p>Use the form above to add your first company project.</p></div>';
        return;
    }

    projects.forEach((p, idx) => {
        list.innerHTML += `
            <div class="item-card" onclick="openProjectDetail(${idx})">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <div>
                        <h3 style="font-size:18px; color:var(--text-color); margin-bottom:4px;">${p.name}</h3>
                        <p style="font-size:12px; color:var(--muted); margin:0;">Client: ${p.client || 'Internal'}</p>
                    </div>
                    <span class="priority-badge ${p.priority || 'Normal'}">${p.priority || 'Normal'}</span>
                </div>
                <div style="margin-top:15px;">
                    <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--muted); margin-bottom:4px;">
                        <span>Progress</span>
                        <span style="color:var(--green); font-weight:700;">${p.progress || 0}%</span>
                    </div>
                    <div style="background:rgba(255,255,255,0.05); height:8px; border-radius:4px; overflow:hidden;">
                        <div style="width:${p.progress || 0}%; background:var(--green); height:100%;"></div>
                    </div>
                </div>
                <div style="margin-top:15px; display:flex; justify-content:space-between; font-size:11px; color:var(--muted);">
                    <span>Budget: $${p.budget || 0}</span>
                    <span>Target: ${p.endDate || 'N/A'}</span>
                </div>
            </div>
        `;
    });
}

function addProject() {
    let name = document.getElementById('projectName').value.trim();
    if (!name) {
        showPopup("Enter project name.");
        return;
    }

    let p = {
        name,
        client: document.getElementById('projectClient').value.trim(),
        priority: document.getElementById('projectPriority').value,
        budget: document.getElementById('projectBudget').value || 0,
        startDate: document.getElementById('projectStartDate').value,
        endDate: document.getElementById('projectEndDate').value,
        progress: document.getElementById('projectProgress').value || 0,
        owner: currentUser.name
    };

    currentUser.projects = currentUser.projects || [];
    currentUser.projects.push(p);

    document.getElementById('projectName').value = '';
    document.getElementById('projectClient').value = '';
    document.getElementById('projectBudget').value = '';
    document.getElementById('projectProgress').value = '';

    saveCurrentData();
    renderProjects();
    updateDashboardOverview();
    showPopup("Project added automatically!");
}

function filterAndRenderProjects() {
    renderProjects();
}

function openProjectDetail(idx) {
    activeProjectIndex = idx;
    let p = currentUser.projects[idx];
    if (!p) return;

    let modal = document.getElementById('projectDetailModal');
    document.getElementById('modalProjectName').innerText = p.name;
    document.getElementById('modalProjectOwner').innerText = p.owner || currentUser.name;
    document.getElementById('modalProjectBudgetDisplay').innerText = `$${p.budget || 0}`;
    document.getElementById('modalProjectTimeline').innerText = `${p.startDate || 'N/A'} to ${p.endDate || 'N/A'}`;
    
    if (modal) modal.style.display = 'flex';
}

function closeProjectDetailModal() {
    let modal = document.getElementById('projectDetailModal');
    if (modal) modal.style.display = 'none';
}

function deleteProject() {
    if (activeProjectIndex > -1 && currentUser.projects) {
        currentUser.projects.splice(activeProjectIndex, 1);
        saveCurrentData();
        closeProjectDetailModal();
        renderProjects();
        updateDashboardOverview();
        showPopup("Project deleted.");
    }
}

// ==========================================================================
// TASK MANAGEMENT & KANBAN ASSIGNMENT
// ==========================================================================
function filterTasks(type) {
    taskFilter = type;
    let btnAll = document.getElementById('btnAllTasks');
    let btnMy = document.getElementById('btnMyTasks');
    if (btnAll && btnMy) {
        if (type === 'my') {
            btnAll.classList.remove('active');
            btnMy.classList.add('active');
        } else {
            btnMy.classList.remove('active');
            btnAll.classList.add('active');
        }
    }
    renderTasks();
}

function renderTasks() {
    let memberSelect = document.getElementById('taskMember');
    if (memberSelect) {
        memberSelect.innerHTML = '<option value="">Select Assignee</option>';
        (currentUser.members || []).forEach(m => {
            memberSelect.innerHTML += `<option value="${m.name}">${m.name} (${m.work || 'Member'})</option>`;
        });
    }

    let todoCards = document.getElementById('todoCards');
    let progressCards = document.getElementById('progressCards');
    let doneCards = document.getElementById('doneCards');

    let todoCount = document.getElementById('todoCount');
    let progressCount = document.getElementById('progressCount');
    let doneCount = document.getElementById('doneCount');

    if (!todoCards || !progressCards || !doneCards) return;

    todoCards.innerHTML = '';
    progressCards.innerHTML = '';
    doneCards.innerHTML = '';

    let tasks = currentUser.tasks || [];
    if (taskFilter === 'my') {
        tasks = tasks.filter(t => isTaskForUser(t, currentUser));
    }

    let todoList = [], progList = [], doneList = [];

    tasks.forEach((t, idx) => {
        let cardHTML = `
            <div class="kanban-card" draggable="true" ondragstart="dragTask(event, ${idx})" onclick="openTaskDetail(${idx})">
                <div style="display:flex; justify-content:space-between; margin-bottom:6px; flex-wrap:wrap; gap:4px;">
                    <span class="priority-badge ${t.priority}">${t.priority}</span>
                    <span style="font-size:10px; color:var(--muted);">${t.project || 'General'}</span>
                </div>
                <h4 style="font-size:13px; color:var(--text-color); margin-bottom:6px;">${t.title}</h4>
                <div style="font-size:11px; color:var(--muted); margin-bottom:4px;">
                    🏢 <strong>${t.company || currentUser.company || 'WorkGrid'}</strong> <span style="font-size:10px; opacity:0.8;">(${t.inviteCode || currentUser.inviteCode || ''})</span>
                </div>
                <div style="font-size:11px; color:var(--muted); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
                    <span>👤 ${t.member || 'Unassigned'}</span>
                    <span>📅 ${t.deadline || 'No date'}</span>
                </div>
                <div style="font-size:10px; color:var(--primary); margin-top:4px; font-weight:600;">
                    ✍️ Assigned by: ${t.assignedBy || 'Admin'}
                </div>
            </div>
        `;
        if (t.status === 'Completed') {
            doneCards.innerHTML += cardHTML;
            doneList.push(t);
        } else if (t.status === 'In Progress') {
            progressCards.innerHTML += cardHTML;
            progList.push(t);
        } else {
            todoCards.innerHTML += cardHTML;
            todoList.push(t);
        }
    });

    if (todoCount) todoCount.innerText = todoList.length;
    if (progressCount) progressCount.innerText = progList.length;
    if (doneCount) doneCount.innerText = doneList.length;
}

function addTask() {
    let title = document.getElementById('taskTitle').value.trim();
    if (!title) {
        showPopup("Enter task title.");
        return;
    }

    let member = document.getElementById('taskMember').value;
    let priority = document.getElementById('taskPriority').value;
    let deadline = document.getElementById('taskDeadline').value;
    let project = document.getElementById('taskProjectSelect').value;

    let selectedMemberObj = (currentUser.members || []).find(m => m.name === member || m.email === member);
    let memberEmail = selectedMemberObj ? selectedMemberObj.email : '';

    let newTask = {
        id: 'task_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        title,
        member: member || 'Unassigned',
        memberEmail: memberEmail,
        company: currentUser.company || 'WorkGrid',
        inviteCode: currentUser.inviteCode || '',
        priority,
        deadline,
        project,
        status: 'Pending',
        assignedBy: currentUser.name + " (" + currentUser.role + ")",
        created: new Date().toLocaleDateString()
    };

    currentUser.tasks = currentUser.tasks || [];
    currentUser.tasks.push(newTask);

    // Automated Notification & Inbox Alert for Assigned Team Member
    let users = getUsers();
    let notifText = `📋 New Task Assigned by ${currentUser.name}: "${title}" | Assignee: ${member || 'All Team'} | Deadline: ${deadline || 'No deadline'}`;
    
    Object.values(users).forEach(u => {
        if (u.company && currentUser.company && u.company.toLowerCase() === currentUser.company.toLowerCase()) {
            u.notifications = u.notifications || [];
            u.notifications.push({
                text: notifText,
                time: new Date().toLocaleTimeString(),
                read: false
            });

            // Send inbox alert directly to assigned team member
            if (isTaskForUser(newTask, u)) {
                u.inbox = u.inbox || [];
                u.inbox.push({
                    from: currentUser.name + " (" + currentUser.role + ")",
                    text: `📢 You have been assigned a new task: "${title}". Company: ${currentUser.company} (Code: ${currentUser.inviteCode || 'N/A'}). Priority: ${priority}. Deadline: ${deadline || 'N/A'}. Project: ${project}.`,
                    time: new Date().toLocaleString()
                });
            }
            users[u.email] = u;
        }
    });
    saveUsers(users);

    document.getElementById('taskTitle').value = '';
    saveCurrentData();
    renderTasks();
    renderMyTasks();
    renderBoardTasks();
    renderSprintReports();
    updateDashboardOverview();
    showPopup(`⚡ Task automated & assigned to ${member || 'team'}! Deadline: ${deadline || 'N/A'}`);
}

function renderMyTasks() {
    let tbody = document.getElementById('myTasksBody');
    let subHeader = document.getElementById('myTasksSubHeader');
    if (!tbody) return;
    tbody.innerHTML = '';

    let tasks = (currentUser.tasks || []).filter(t => isTaskForUser(t, currentUser));
    
    if (subHeader) {
        subHeader.innerText = `Focused view of ${tasks.length} task(s) assigned directly to ${currentUser.name} (${currentUser.email}).`;
    }

    if (tasks.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--muted); font-style:italic;">No tasks assigned directly to your profile yet. Tasks assigned by Admin will automatically appear here.</td></tr>';
        return;
    }

    tasks.forEach(t => {
        tbody.innerHTML += `
            <tr>
                <td style="font-weight:700;">${t.title}</td>
                <td><span style="font-weight:600; color:var(--text-color);">${t.company || currentUser.company || 'WorkGrid'}</span> <br><span style="font-size:10px; color:var(--muted);">${t.inviteCode || currentUser.inviteCode || ''}</span></td>
                <td>${t.project || 'General'}</td>
                <td><span class="priority-badge ${t.priority}">${t.priority}</span></td>
                <td>${t.deadline || 'N/A'}</td>
                <td style="color:var(--primary); font-weight:600;">${t.assignedBy || 'Admin'}</td>
                <td style="color:${t.status === 'Completed' ? 'var(--green)' : 'var(--orange)'}; font-weight:700;">${t.status}</td>
                <td><button class="btn small-btn" onclick="toggleTaskStatusDirect('${t.title}')" style="padding:4px 10px; font-size:10px;">Change Status</button></td>
            </tr>
        `;
    });
}

function toggleTaskStatusDirect(title) {
    let t = (currentUser.tasks || []).find(x => x.title === title);
    if (t) {
        if (t.status === 'Pending') t.status = 'In Progress';
        else if (t.status === 'In Progress') t.status = 'Completed';
        else t.status = 'Pending';

        saveCurrentData();
        renderTasks();
        renderMyTasks();
        renderBoardTasks();
        renderSprintReports();
        updateDashboardOverview();
        showPopup("Task status updated.");
    }
}

function renderBoardTasks() {
    let todoCards = document.getElementById('boardTodoCards');
    let progCards = document.getElementById('boardProgressCards');
    let revCards = document.getElementById('boardReviewCards');
    let testCards = document.getElementById('boardTestingCards');
    let doneCards = document.getElementById('boardDoneCards');

    if (!todoCards) return;

    todoCards.innerHTML = ''; progCards.innerHTML = ''; revCards.innerHTML = ''; testCards.innerHTML = ''; doneCards.innerHTML = '';

    (currentUser.tasks || []).forEach((t, idx) => {
        let html = `
            <div class="kanban-card" draggable="true" ondragstart="dragTask(event, ${idx})">
                <div style="display:flex; justify-content:space-between; margin-bottom:4px; flex-wrap:wrap; gap:4px;">
                    <span class="priority-badge ${t.priority}">${t.priority}</span>
                    <span style="font-size:10px; color:var(--primary); font-weight:600;">${t.inviteCode || currentUser.inviteCode || ''}</span>
                </div>
                <h4 style="font-size:12px; margin:6px 0; color:var(--text-color);">${t.title}</h4>
                <div style="font-size:10px; color:var(--muted);">🏢 ${t.company || currentUser.company || 'WorkGrid'}</div>
                <div style="font-size:10px; color:var(--muted); margin-top:2px;">👤 Assignee: ${t.member || 'None'}</div>
                <div style="font-size:10px; color:var(--primary); margin-top:2px; font-weight:600;">✍️ ${t.assignedBy || 'Admin'}</div>
                <div style="font-size:10px; color:var(--muted); margin-top:2px;">📅 ${t.deadline || 'No date'}</div>
            </div>
        `;
        if (t.status === 'Completed') doneCards.innerHTML += html;
        else if (t.status === 'Testing') testCards.innerHTML += html;
        else if (t.status === 'Review') revCards.innerHTML += html;
        else if (t.status === 'In Progress') progCards.innerHTML += html;
        else todoCards.innerHTML += html;
    });
}

function dragTask(e, idx) {
    e.dataTransfer.setData("text/plain", idx);
}

function allowDrop(e) {
    e.preventDefault();
}

function dropTask(e, status) {
    e.preventDefault();
    let idx = e.dataTransfer.getData("text/plain");
    if (currentUser.tasks && currentUser.tasks[idx]) {
        currentUser.tasks[idx].status = status;
        saveCurrentData();
        renderTasks();
        renderMyTasks();
        renderBoardTasks();
        renderSprintReports();
        updateDashboardOverview();
        showPopup(`Task moved to ${status}`);
    }
}

function dropBoardTask(e, status) {
    dropTask(e, status);
}

function openTaskDetail(idx) {
    activeTaskIndex = idx;
    let t = currentUser.tasks[idx];
    if (!t) return;

    let modal = document.getElementById('taskDetailModal');
    document.getElementById('modalTaskTitle').innerText = t.title;
    document.getElementById('modalTaskAssignee').innerText = t.member || 'Unassigned';
    
    let select = document.getElementById('modalTaskStatusSelect');
    if (select) {
        select.innerHTML = `
            <option value="Pending" ${t.status === 'Pending' ? 'selected' : ''}>To Do / Pending</option>
            <option value="In Progress" ${t.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Review" ${t.status === 'Review' ? 'selected' : ''}>Review</option>
            <option value="Testing" ${t.status === 'Testing' ? 'selected' : ''}>Testing</option>
            <option value="Completed" ${t.status === 'Completed' ? 'selected' : ''}>Completed</option>
        `;
    }
    if (modal) modal.style.display = 'flex';
}

function closeTaskDetailModal() {
    let modal = document.getElementById('taskDetailModal');
    if (modal) modal.style.display = 'none';
}

function saveTaskModalChanges() {
    if (activeTaskIndex > -1 && currentUser.tasks[activeTaskIndex]) {
        let select = document.getElementById('modalTaskStatusSelect');
        if (select) currentUser.tasks[activeTaskIndex].status = select.value;
        saveCurrentData();
        closeTaskDetailModal();
        renderTasks();
        renderMyTasks();
        renderBoardTasks();
        renderSprintReports();
        updateDashboardOverview();
        showPopup("Task changes saved.");
    }
}

function deleteTask() {
    if (activeTaskIndex > -1 && currentUser.tasks) {
        currentUser.tasks.splice(activeTaskIndex, 1);
        saveCurrentData();
        closeTaskDetailModal();
        renderTasks();
        renderMyTasks();
        renderBoardTasks();
        renderSprintReports();
        updateDashboardOverview();
        showPopup("Task deleted.");
    }
}

// ==========================================================================
// TEAMS & GROUP INVITATIONS
// ==========================================================================
function renderMembers() {
    let list = document.getElementById('memberList');
    let inviteDisplay = document.getElementById('companyInviteCodeDisplay');
    let totalBadge = document.getElementById('totalMembersCountBadge');
    let companyBadge = document.getElementById('companyNameMembersBadge');

    if (!list) return;

    if (inviteDisplay) {
        inviteDisplay.innerText = currentUser.inviteCode || generateInviteCode(currentUser.company || 'WorkGrid');
    }

    let members = currentUser.members || [];

    if (totalBadge) {
        totalBadge.innerText = `${members.length} Member${members.length !== 1 ? 's' : ''}`;
    }
    if (companyBadge) {
        companyBadge.innerText = currentUser.company || 'WorkGrid';
    }

    list.innerHTML = '';

    if (members.length === 0) {
        list.innerHTML = '<div style="grid-column: 1 / -1; text-align:center; color:var(--muted); padding:25px; font-style:italic;">No team members added yet. Share your Group Invite Code above so teammates can join!</div>';
        return;
    }

    members.forEach((m, idx) => {
        let avatarTag = m.photo ? `<img src="${m.photo}" class="profile-photo" style="width:50px; height:50px; border-radius:50%; object-fit:cover;">` : `<div style="width:50px; height:50px; border-radius:50%; background:linear-gradient(135deg, var(--green), var(--blue)); display:flex; justify-content:center; align-items:center; font-weight:800; color:#00111c;">${getInitial(m.name)}</div>`;

        let isSelf = (currentUser && currentUser.email && m.email && currentUser.email.toLowerCase() === m.email.toLowerCase());

        list.innerHTML += `
            <div class="item-card" style="display:flex; gap:15px; align-items:center; border-left: 4px solid ${isSelf ? 'var(--green)' : 'var(--purple)'};">
                ${avatarTag}
                <div style="flex:1;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <h3 style="font-size:16px; margin:0; color:var(--text-color);">${m.name} ${isSelf ? '<span style="font-size:10px; background:var(--purple); color:white; padding:1px 6px; border-radius:8px;">(You)</span>' : ''}</h3>
                        <span style="font-size:11px; font-weight:700; color:var(--purple);">${m.work || 'Team Member'}</span>
                    </div>
                    <p style="font-size:12px; color:var(--muted); margin:4px 0 6px 0;">📧 ${m.email}</p>
                    <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                        <span style="font-size:10px; background:rgba(16,185,129,0.15); color:var(--green); padding:2px 8px; border-radius:10px; font-weight:700;">● Active Workspace Member</span>
                    </div>
                </div>
            </div>
        `;
    });
}

function addMember() {
    let name = document.getElementById('memberName').value.trim();
    let work = document.getElementById('memberWork').value.trim();
    let email = document.getElementById('memberEmail').value.trim().toLowerCase();
    let role = document.getElementById('memberRole')?.value || 'Member';
    let photo = document.getElementById('memberPhoto')?.value || '';

    if (!name || !email) {
        showPopup("Enter member name and email.");
        return;
    }
    if (!isValidName(name)) {
        alert("Invalid Name! Please enter letters only (no numbers or special symbols).");
        showPopup("Invalid Name! Enter letters only.");
        return;
    }

    currentUser.members = currentUser.members || [];
    let existing = currentUser.members.find(m => m.email && m.email.toLowerCase() === email.toLowerCase());
    if (!existing) {
        currentUser.members.push({ name, work: work || role, email, photo });
    } else {
        existing.name = name;
        existing.work = work || role;
        if (photo) existing.photo = photo;
    }

    // Save company shared members array in localStorage
    saveCompanyData('members', currentUser.members);

    // Ensure account credentials exist in getUsers() so old/new member email & password stay stored
    let users = getUsers();
    if (!users[email]) {
        let tempPassword = "User123!";
        let inviteCode = currentUser.inviteCode || generateInviteCode(currentUser.company || 'WorkGrid');

        users[email] = {
            name,
            email,
            password: tempPassword,
            role: role || 'Member',
            company: currentUser.company || 'WorkGrid',
            inviteCode: inviteCode,
            photo: photo,
            projects: currentUser.projects || [],
            tasks: currentUser.tasks || [],
            members: currentUser.members,
            events: [], files: [], folders: ["Designs", "Specs", "Reports"], inbox: [], sent: [], sheet: [], notifications: [], phone: '', department: '', skills: '', bio: '', twoFA: false, notifPref: true
        };

        let creds = JSON.parse(localStorage.getItem("workgridStoredCredentials")) || {};
        creds[email] = tempPassword;
        localStorage.setItem("workgridStoredCredentials", JSON.stringify(creds));

        let autocompletes = JSON.parse(localStorage.getItem("workgridAutocompletes")) || [];
        if (!autocompletes.includes(email)) autocompletes.push(email);
        localStorage.setItem("workgridAutocompletes", JSON.stringify(autocompletes));
    }

    // Sync updated members list into all user accounts in this company
    Object.values(users).forEach(u => {
        if (u.company && currentUser.company && u.company.toLowerCase() === currentUser.company.toLowerCase()) {
            u.members = currentUser.members;
            users[u.email] = u;
        }
    });
    saveUsers(users);

    document.getElementById('memberName').value = '';
    document.getElementById('memberWork').value = '';
    document.getElementById('memberEmail').value = '';

    saveCurrentData();
    renderMembers();
    renderTasks();
    updateDashboardOverview();
    showPopup(`👥 Team member ${name} (${email}) added! Total workspace members: ${currentUser.members.length}`);
}

function copyInviteCode() {
    let code = currentUser.inviteCode || generateInviteCode(currentUser.company || 'WorkGrid');
    navigator.clipboard.writeText(code).then(() => {
        showPopup(`Copied Group Invite Code: ${code}`);
    }).catch(() => {
        showPopup(`Invite Code: ${code}`);
    });
}

// ==========================================================================
// AUTOMATED SPRINT REPORTS & AI SUMMARIZATION
// ==========================================================================
function renderSprintReports() {
    let tasks = currentUser.tasks || [];
    let completed = tasks.filter(t => t.status === 'Completed').length;
    let total = tasks.length || 1;
    let completionPct = Math.round((completed / total) * 100);

    let velocityVal = document.getElementById('sprintVelocityVal');
    let burndownVal = document.getElementById('sprintBurndownVal');
    let completionVal = document.getElementById('sprintCompletionPct');

    if (velocityVal) velocityVal.innerText = `${completed} pts`;
    if (burndownVal) burndownVal.innerText = completionPct > 70 ? "Optimal Line" : "On Track";
    if (completionVal) completionVal.innerText = `${completionPct}%`;

    renderBurndownSVGChart();
    generateAISprintSummary();
}

function renderBurndownSVGChart() {
    let container = document.getElementById('sprintBurndownChartContainer');
    if (!container) return;

    let tasks = currentUser.tasks || [];
    let total = tasks.length || 10;
    let completed = tasks.filter(t => t.status === 'Completed').length;

    container.innerHTML = `
        <svg width="100%" height="100%" viewBox="0 0 500 200" preserveAspectRatio="none" style="overflow:visible;">
            <line x1="40" y1="20" x2="40" y2="170" stroke="var(--line)" stroke-width="2" />
            <line x1="40" y1="170" x2="480" y2="170" stroke="var(--line)" stroke-width="2" />
            
            <!-- Ideal Burn-down Line -->
            <line x1="40" y1="30" x2="480" y2="170" stroke="var(--muted)" stroke-width="2" stroke-dasharray="6,6" />
            
            <!-- Actual Burn-down Line -->
            <path d="M 40 30 Q 200 60, 300 110 T 480 ${170 - (completed * 10)}" fill="none" stroke="var(--green)" stroke-width="4" />
            
            <circle cx="480" cy="${170 - (completed * 10)}" r="6" fill="var(--green)" />
            
            <text x="40" y="192" fill="var(--muted)" font-size="10">Day 1</text>
            <text x="180" y="192" fill="var(--muted)" font-size="10">Day 3</text>
            <text x="330" y="192" fill="var(--muted)" font-size="10">Day 5</text>
            <text x="450" y="192" fill="var(--muted)" font-size="10">Day 7 (End)</text>
        </svg>
    `;
}

function generateAISprintSummary() {
    let textElem = document.getElementById('aiSprintSummaryText');
    if (!textElem) return;

    let tasks = currentUser.tasks || [];
    let completed = tasks.filter(t => t.status === 'Completed').length;
    let total = tasks.length;
    let pending = tasks.filter(t => t.status === 'Pending').length;

    let text = `🤖 **End-of-Week AI Executive Report:**\n\n`;
    text += `• **Velocity:** Delivered ${completed} completed task cards this sprint cycle.\n`;
    text += `• **Sprint Completion:** Reached ${total ? Math.round((completed/total)*100) : 100}% task completion rate across the company.\n`;
    text += `• **Burn-Down Rate:** Velocity trend is operating at target cadence. ${pending} tasks remain in queue for next sprint.\n`;
    text += `• **AI Recommendation:** High team momentum. Reallocate unassigned tasks to optimize capacity for next week.`;

    textElem.innerText = text;
}

function regenerateAISprintSummary() {
    generateAISprintSummary();
    showPopup("AI Sprint Summary refreshed.");
}

function exportSprintReportPDF() {
    let tasks = currentUser.tasks || [];
    let completed = tasks.filter(t => t.status === 'Completed').length;
    let total = tasks.length;
    let pct = total ? Math.round((completed/total)*100) : 100;

    let printWin = window.open('', '_blank');
    printWin.document.write(`
        <html>
        <head>
            <title>Sprint Report - ${currentUser.company || 'WorkGrid'}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 40px; color: #1e293b; }
                h1 { color: #10b981; }
                .card { border: 1px solid #cbd5e1; padding: 15px; margin-bottom: 20px; border-radius: 8px; }
                table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                th, td { border: 1px solid #cbd5e1; padding: 10px; text-align: left; }
                th { background: #f8fafc; }
            </style>
        </head>
        <body>
            <h1>⚡ WorkGrid Sprint Summary Report</h1>
            <p><strong>Company Workspace:</strong> ${currentUser.company || 'WorkGrid'}</p>
            <p><strong>Generated Date:</strong> ${new Date().toLocaleDateString()}</p>
            <hr>
            <div class="card">
                <h3>Sprint Metrics Overview</h3>
                <p><strong>Velocity Delivered:</strong> ${completed} Story Points</p>
                <p><strong>Task Completion Rate:</strong> ${pct}%</p>
                <p><strong>Burn-down Rate:</strong> Target Cadence Met</p>
            </div>
            <div class="card">
                <h3>Executive Summary</h3>
                <p>The company sprint has achieved a ${pct}% completion rate. Automated velocity metrics indicate steady output across team members.</p>
            </div>
            <h3>Task Breakdown</h3>
            <table>
                <tr><th>Task Title</th><th>Assignee</th><th>Priority</th><th>Status</th></tr>
                ${tasks.map(t => `<tr><td>${t.title}</td><td>${t.member || 'Unassigned'}</td><td>${t.priority}</td><td>${t.status}</td></tr>`).join('')}
            </table>
            <script>window.onload = function() { window.print(); }</script>
        </body>
        </html>
    `);
    printWin.document.close();
}

// ==========================================================================
// PROJECT FILES DIRECTORY & DRAG AND DROP
// ==========================================================================
function renderFiles() {
    let tbody = document.getElementById('filesListBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let files = currentUser.files || [];
    if (files.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--muted); font-style:italic;">No files uploaded yet. Drag & drop files above to attach to workspace.</td></tr>';
        return;
    }

    files.forEach((f, idx) => {
        tbody.innerHTML += `
            <tr>
                <td style="font-weight:700;">📄 ${f.name}</td>
                <td>${f.folder || 'General'}</td>
                <td>${f.uploadedBy || currentUser.name}</td>
                <td>${f.size || '120 KB'}</td>
                <td>
                    <button class="btn small-btn" onclick="downloadFile(${idx})" style="padding:4px 10px; font-size:10px;">💾 Download</button>
                    <button class="btn small-btn danger" onclick="deleteFile(${idx})" style="padding:4px 10px; font-size:10px;">🗑️ Delete</button>
                </td>
            </tr>
        `;
    });
}

function uploadWorkspaceFile() {
    let input = document.getElementById('fileUploadInput');
    let file = input.files[0];
    if (!file) return;

    let reader = new FileReader();
    reader.onload = (e) => {
        let newFile = {
            name: file.name,
            size: (file.size / 1024).toFixed(1) + ' KB',
            folder: 'Projects',
            uploadedBy: currentUser.name,
            data: e.target.result
        };
        currentUser.files = currentUser.files || [];
        currentUser.files.push(newFile);
        saveCurrentData();
        renderFiles();
        showPopup(`File "${file.name}" uploaded successfully!`);
    };
    reader.readAsDataURL(file);
    input.value = '';
}

function downloadFile(idx) {
    let f = currentUser.files[idx];
    if (!f || !f.data) return;
    let a = document.createElement('a');
    a.href = f.data;
    a.download = f.name;
    a.click();
}

function deleteFile(idx) {
    if (currentUser.files && currentUser.files[idx]) {
        currentUser.files.splice(idx, 1);
        saveCurrentData();
        renderFiles();
        showPopup("File deleted.");
    }
}

function setupFilesDropZone() {
    let zone = document.getElementById('projectFilesDropZone');
    let input = document.getElementById('fileUploadInput');
    if (!zone || !input) return;

    zone.addEventListener('click', () => input.click());
    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.style.borderColor = 'var(--green)';
        zone.style.background = 'rgba(16,185,129,0.1)';
    });
    zone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        zone.style.borderColor = 'var(--purple)';
        zone.style.background = 'rgba(0,0,0,0.2)';
    });
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.style.borderColor = 'var(--purple)';
        zone.style.background = 'rgba(0,0,0,0.2)';
        if (e.dataTransfer.files.length) {
            input.files = e.dataTransfer.files;
            uploadWorkspaceFile();
        }
    });
}

// ==========================================================================
// WHITEBOARD CANVAS WITH PHOTO UPLOAD & COLOR CIRCLE
// ==========================================================================
function setTool(tool) {
    currentTool = tool;
    let pen = document.getElementById('penTool');
    let eraser = document.getElementById('eraserTool');
    let rect = document.getElementById('rectTool');
    let circle = document.getElementById('circleTool');
    let line = document.getElementById('lineTool');

    if (pen) pen.classList.remove('active');
    if (eraser) eraser.classList.remove('active');
    if (rect) rect.classList.remove('active');
    if (circle) circle.classList.remove('active');
    if (line) line.classList.remove('active');

    if (tool === 'pen' && pen) pen.classList.add('active');
    if (tool === 'eraser' && eraser) eraser.classList.add('active');
    if (tool === 'rect' && rect) rect.classList.add('active');
    if (tool === 'circle' && circle) circle.classList.add('active');
    if (tool === 'line' && line) line.classList.add('active');
}

function getCanvasPosition(e) {
    let canvas = document.getElementById('boardCanvas');
    let r = canvas.getBoundingClientRect(), x = e.clientX, y = e.clientY;
    if (e.touches && e.touches.length) {
        x = e.touches[0].clientX;
        y = e.touches[0].clientY;
    }
    return {
        x: (x - r.left) * (canvas.width / r.width),
        y: (y - r.top) * (canvas.height / r.height)
    };
}

function startDrawing(e) {
    e.preventDefault();
    drawing = true;
    let canvas = document.getElementById('boardCanvas');
    let ctx = canvas.getContext('2d');
    let p = getCanvasPosition(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    window.startPointX = p.x;
    window.startPointY = p.y;

    if (currentTool !== 'pen' && currentTool !== 'eraser') {
        window.tempCanvasData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
}

function stopDrawing() {
    drawing = false;
}

function drawOnBoard(e) {
    if (!drawing) return;
    e.preventDefault();
    let canvas = document.getElementById('boardCanvas');
    let ctx = canvas.getContext('2d');
    let p = getCanvasPosition(e);

    let color = document.getElementById('drawColor').value;
    let size = Number(document.getElementById('markerSize').value);

    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (currentTool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = size * 4;
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    } else if (currentTool === 'pen') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
    } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.putImageData(window.tempCanvasData, 0, 0);
        ctx.beginPath();
        if (currentTool === 'rect') {
            ctx.rect(window.startPointX, window.startPointY, p.x - window.startPointX, p.y - window.startPointY);
        } else if (currentTool === 'circle') {
            let r = Math.sqrt(Math.pow(p.x - window.startPointX, 2) + Math.pow(p.y - window.startPointY, 2));
            ctx.arc(window.startPointX, window.startPointY, r, 0, 2 * Math.PI);
        } else if (currentTool === 'line') {
            ctx.moveTo(window.startPointX, window.startPointY);
            ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
    }
}

function initBoard() {
    if (boardReady) return;
    let canvas = document.getElementById('boardCanvas');
    if (!canvas) return;

    boardReady = true;
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', drawOnBoard);
    window.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('touchstart', startDrawing, { passive: false });
    canvas.addEventListener('touchmove', drawOnBoard, { passive: false });
    window.addEventListener('touchend', stopDrawing);

    setupWhiteboardColorIndicator();
}

function clearBoard() {
    let canvas = document.getElementById('boardCanvas');
    if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

function addUploadedImageToBoard() {
    let file = document.getElementById('boardImageFile').files[0];
    if (!file) return;

    let reader = new FileReader();
    reader.onload = e => {
        let img = new Image();
        img.onload = () => {
            let canvas = document.getElementById('boardCanvas');
            let ctx = canvas.getContext('2d');
            let maxW = canvas.width * 0.45, ratio = img.height / img.width, w = maxW, h = w * ratio;
            if (h > canvas.height * 0.55) {
                h = canvas.height * 0.55;
                w = h / ratio;
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(img, 40, 40, w, h);
            showPopup("Photo inserted onto whiteboard canvas!");
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    document.getElementById('boardImageFile').value = '';
}

function exportBoardAsImage() {
    let canvas = document.getElementById('boardCanvas');
    if (!canvas) return;
    let link = document.createElement('a');
    link.download = 'whiteboard_sketch.png';
    link.href = canvas.toDataURL();
    link.click();
    showPopup("Whiteboard exported!");
}

function setupWhiteboardColorIndicator() {
    let picker = document.getElementById('drawColor');
    let indicator = document.getElementById('colorIndicator');
    if (picker && indicator) {
        picker.addEventListener('input', () => {
            indicator.style.backgroundColor = picker.value;
            indicator.style.boxShadow = `0 0 10px ${picker.value}`;
        });
    }
}

// ==========================================================================
// REAL-TIME TEAM CHAT ROOM
// ==========================================================================
function getCompanyChats() {
    let company = currentUser ? (currentUser.company || 'WorkGrid') : 'WorkGrid';
    return JSON.parse(localStorage.getItem('workgridCompanyChats_' + company)) || [];
}

function saveCompanyChats(chats) {
    let company = currentUser ? (currentUser.company || 'WorkGrid') : 'WorkGrid';
    localStorage.setItem('workgridCompanyChats_' + company, JSON.stringify(chats));
}

function renderTeamChat() {
    let messagesDiv = document.getElementById('teamChatMessages');
    if (!messagesDiv) return;
    messagesDiv.innerHTML = '';

    let companyMessages = getCompanyChats();
    if (companyMessages.length === 0) {
        messagesDiv.innerHTML = '<div style="color:var(--muted); text-align:center; margin-top:150px; font-style:italic;">No broadcast messages yet. Type below to chat with your team!</div>';
        return;
    }

    companyMessages.forEach(msg => {
        let isMe = currentUser && msg.email === currentUser.email;
        let avatarTag = isMe ? '' : `<div style="font-size:10px; font-weight:800; color:var(--green); margin-bottom:2px;">${msg.user}</div>`;

        messagesDiv.innerHTML += `
            <div style="margin-bottom:8px; max-width:80%; padding:10px 14px; border-radius:14px; align-self:${isMe ? 'flex-end' : 'flex-start'}; background:${isMe ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255,255,255,0.05)'}; border:1px solid var(--line);">
                ${avatarTag}
                <div style="font-size:12px; color:var(--text-color);">${msg.text}</div>
                <div style="font-size:9px; color:var(--muted); text-align:right; margin-top:4px;">${msg.time}</div>
            </div>
        `;
    });
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function sendTeamChatMessage() {
    let input = document.getElementById('teamChatInput');
    let text = input.value.trim();
    if (!text) return;

    let chats = getCompanyChats();
    let message = {
        user: currentUser.name,
        email: currentUser.email,
        text: text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    chats.push(message);
    saveCompanyChats(chats);

    input.value = '';
    renderTeamChat();
    showPopup("Message sent to team!");
}

function checkTeamChatEnter(e) {
    if (e.key === 'Enter') sendTeamChatMessage();
}

// ==========================================================================
// SPREADSHEET & GRAMMAR ASSISTANT
// ==========================================================================
function renderSheet() {
    let tbody = document.getElementById('sheetBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    (currentUser.sheet || []).forEach(row => addSheetRow(row));
}

function addSheetRow(data = ['', '', '', '']) {
    let tbody = document.getElementById('sheetBody');
    if (!tbody) return;

    let tr = document.createElement('tr');
    ['Name', 'Task', 'Status', 'Notes'].forEach((_, i) => {
        let td = document.createElement('td');
        td.innerHTML = `<input value="${data[i] || ''}" style="width:100%; border:none; background:transparent; color:var(--text-color); outline:none;">`;
        tr.appendChild(td);
    });
    tbody.appendChild(tr);
}

function saveSheet() {
    let tbody = document.getElementById('sheetBody');
    if (!tbody) return;
    currentUser.sheet = [...tbody.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('input')].map(i => i.value));
    saveCurrentData();
    showPopup("Spreadsheet saved!");
}

function exportToExcel() {
    let tbody = document.getElementById('sheetBody');
    if (!tbody) return;
    let csv = "Name,Task,Status,Notes\n";
    let rows = [...tbody.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('input')].map(i => i.value));
    rows.forEach(r => csv += `"${r[0]}","${r[1]}","${r[2]}","${r[3]}"\n`);

    let blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    let link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `Spreadsheet_${new Date().toLocaleDateString()}.csv`;
    link.click();
}

function importCSV() {
    let file = document.getElementById('sheetImportFile').files[0];
    if (!file) return;
    let reader = new FileReader();
    reader.onload = (e) => {
        let text = e.target.result;
        let rows = text.split('\n').map(line => line.split(',').map(cell => cell.replace(/^"|"$/g, '').trim()));
        currentUser.sheet = rows.slice(1).filter(r => r.length >= 4);
        saveCurrentData();
        renderSheet();
        showPopup("CSV imported successfully!");
    };
    reader.readAsText(file);
    document.getElementById('sheetImportFile').value = '';
}

function checkSpreadsheetGrammar() {
    let tbody = document.getElementById('sheetBody');
    let panel = document.getElementById('grammarSuggestionPanel');
    let list = document.getElementById('grammarIssuesList');
    if (!tbody || !panel || !list) return;

    list.innerHTML = '';
    let inputs = tbody.querySelectorAll('input');
    let issues = [];

    inputs.forEach(input => {
        let val = input.value.trim();
        if (!val) return;
        let words = val.split(/\s+/);
        words.forEach(w => {
            let clean = w.toLowerCase().replace(/[^a-z]/g, '');
            if (clean === 'teh') {
                issues.push({ text: w, suggestion: 'the', desc: 'Typo: "teh" -> "the"', input });
            } else if (clean === 'dont') {
                issues.push({ text: w, suggestion: "don't", desc: 'Contraction apostrophe missing', input });
            }
        });
    });

    if (issues.length === 0) {
        panel.style.display = 'none';
        showPopup("✨ Grammar check passed. No issues found!");
        return;
    }

    issues.forEach((issue, idx) => {
        let div = document.createElement('div');
        div.style.display = 'flex';
        div.style.justifySpaceBetween = 'space-between';
        div.style.padding = '8px';
        div.style.background = 'rgba(255,255,255,0.05)';
        div.style.borderRadius = '8px';
        div.innerHTML = `
            <div><strong>${issue.desc}</strong> (Original: "${issue.text}")</div>
            <button class="btn small-btn" onclick="applyGrammarSuggestion(${idx})">Change to "${issue.suggestion}"</button>
        `;
        list.appendChild(div);
        window.activeGrammarIssues = window.activeGrammarIssues || [];
        window.activeGrammarIssues[idx] = issue;
    });

    panel.style.display = 'block';
    showPopup(`⚠️ Found ${issues.length} grammar issue(s).`);
}

function applyGrammarSuggestion(idx) {
    let issue = window.activeGrammarIssues[idx];
    if (issue && issue.input) {
        issue.input.value = issue.input.value.replace(issue.text, issue.suggestion);
        showPopup("Grammar issue corrected!");
        checkSpreadsheetGrammar();
    }
}

// ==========================================================================
// CALENDAR & EVENTS
// ==========================================================================
function renderCalendar() {
    let grid = document.getElementById('calendarGrid');
    let monthName = document.getElementById('monthName');
    let calMember = document.getElementById('calMember');
    if (!grid) return;

    if (calMember) {
        calMember.innerHTML = '<option value="All Team Members">All Team Members</option>';
        (currentUser.members || []).forEach(m => {
            calMember.innerHTML += `<option value="${m.name}">${m.name}</option>`;
        });
    }

    let year = currentDate.getFullYear();
    let month = currentDate.getMonth();

    if (monthName) {
        monthName.innerText = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
    }

    grid.innerHTML = '';

    // Day Headers
    let dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    dayNames.forEach(d => {
        grid.innerHTML += `<div class="cal-hdr">${d}</div>`;
    });

    let firstDayIndex = new Date(year, month, 1).getDay();
    let daysInMonth = new Date(year, month + 1, 0).getDate();
    let today = new Date();
    let isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

    // Render Empty Cells for Days of Previous Month
    for (let e = 0; e < firstDayIndex; e++) {
        grid.innerHTML += `<div class="cal-day-cell empty-cell"></div>`;
    }

    // Render Calendar Days
    let events = currentUser.events || [];

    for (let i = 1; i <= daysInMonth; i++) {
        let isToday = isCurrentMonth && today.getDate() === i;
        let dayEvents = events.filter(ev => Number(ev.day) === i);
        
        let eventTags = dayEvents.map(ev => {
            let badgeBg = 'var(--purple)';
            if (ev.type === 'Meeting') badgeBg = 'var(--blue)';
            else if (ev.type === 'Deadline') badgeBg = 'var(--red)';
            else if (ev.type === 'Review') badgeBg = 'var(--orange)';
            return `<div class="cal-event-tag" style="background:${badgeBg};">${ev.title}</div>`;
        }).join('');

        grid.innerHTML += `
            <div class="cal-day-cell ${isToday ? 'today' : ''}">
                <div class="cal-day-num">${i} ${isToday ? '<span class="today-badge">TODAY</span>' : ''}</div>
                <div class="cal-events-wrap">${eventTags}</div>
            </div>
        `;
    }
}

function changeMonth(dir) {
    currentDate.setMonth(currentDate.getMonth() + dir);
    renderCalendar();
}

function addCalendarEvent() {
    let day = document.getElementById('calDay').value;
    let title = document.getElementById('calEvent').value.trim();
    if (!day || !title) {
        showPopup("Enter day number and event title.");
        return;
    }

    currentUser.events = currentUser.events || [];
    currentUser.events.push({ day, title, member: document.getElementById('calMember').value });

    document.getElementById('calDay').value = '';
    document.getElementById('calEvent').value = '';

    saveCurrentData();
    renderCalendar();
    updateDashboardOverview();
    showPopup("Calendar event added!");
}

// ==========================================================================
// INBOX & MESSAGING
// ==========================================================================
function showInboxTab(tab) {
    inboxTab = tab;
    renderInbox();
}

function renderInbox() {
    let list = document.getElementById('inboxList');
    if (!list) return;
    list.innerHTML = '';
    let msgList = inboxTab === 'received' ? (currentUser.inbox || []) : (currentUser.sent || []);

    if (msgList.length === 0) {
        list.innerHTML = '<div class="item-card"><h3>No messages yet</h3><p>Your inbox messages will appear here.</p></div>';
        return;
    }

    msgList.forEach(m => {
        list.innerHTML += `
            <div class="item-card" style="margin-bottom:12px;">
                <h4 style="font-size:14px; margin-bottom:4px;">${inboxTab === 'received' ? 'From' : 'To'}: ${inboxTab === 'received' ? m.from : m.to}</h4>
                <p style="font-size:12px; color:var(--text-color); margin:0;">${m.text}</p>
                <div style="font-size:10px; color:var(--muted); margin-top:6px;">${m.time || ''}</div>
            </div>
        `;
    });
}

function sendInboxMessage(isEmailDispatch) {
    let toInput = document.getElementById('msgTo');
    let textInput = document.getElementById('msgText');
    if (!toInput || !textInput) return;

    let to = toInput.value.trim().toLowerCase();
    let text = textInput.value.trim();
    if (!to || !text) {
        showPopup("Enter recipient email and message.");
        return;
    }

    currentUser.sent = currentUser.sent || [];
    currentUser.sent.push({ to, text, time: new Date().toLocaleString() });

    let users = getUsers();
    if (users[to]) {
        users[to].inbox = users[to].inbox || [];
        users[to].inbox.push({ from: currentUser.email, text, time: new Date().toLocaleString() });
        users[to].notifications = users[to].notifications || [];
        users[to].notifications.push({ text: `Message from ${currentUser.name}: "${text.slice(0,25)}..."`, time: new Date().toLocaleTimeString() });
        saveUsers(users);
    }

    toInput.value = '';
    textInput.value = '';
    saveCurrentData();
    renderInbox();
    showPopup("Message sent!");
}

// ==========================================================================
// NOTIFICATIONS
// ==========================================================================
function renderNotifications() {
    let container = document.getElementById('notificationsLogContainer');
    if (!container) return;
    container.innerHTML = '';

    let notifs = currentUser.notifications || [];
    if (notifs.length === 0) {
        container.innerHTML = '<div style="color:var(--muted); text-align:center; padding:20px; font-style:italic;">No notification logs.</div>';
        return;
    }

    notifs.forEach(n => {
        container.innerHTML += `
            <div style="background:rgba(255,255,255,0.03); border:1px solid var(--line); border-radius:12px; padding:12px;">
                <div style="font-size:12px; font-weight:700; color:var(--text-color);">${n.text}</div>
                <div style="font-size:10px; color:var(--muted); margin-top:4px;">${n.time || ''}</div>
            </div>
        `;
    });
}

function clearWorkspaceNotifications() {
    currentUser.notifications = [];
    saveCurrentData();
    renderNotifications();
    showPopup("Notifications cleared.");
}

// ==========================================================================
// PERSONAL PROFILE & SETTINGS
// ==========================================================================
function loadUserProfile() {
    if (!currentUser) return;
    let name = document.getElementById('profileCardName');
    let role = document.getElementById('profileCardRole');
    let email = document.getElementById('profileEmail');
    let phone = document.getElementById('profilePhone');
    let dept = document.getElementById('profileDept');
    let skills = document.getElementById('profileSkills');
    let bio = document.getElementById('profileBio');
    let preview = document.getElementById('profilePhotoPreviewImage');
    let text = document.getElementById('profileZoneText');

    if (name) name.innerText = currentUser.name;
    if (role) role.innerText = currentUser.role;
    if (email) email.value = currentUser.email;
    if (phone) phone.value = currentUser.phone || '';
    if (dept) dept.value = currentUser.department || '';
    if (skills) skills.value = currentUser.skills || '';
    if (bio) bio.value = currentUser.bio || '';

    if (preview && text) {
        if (currentUser.photo) {
            preview.src = currentUser.photo;
            preview.style.display = 'block';
            text.style.display = 'none';
        } else {
            preview.style.display = 'none';
            text.style.display = 'block';
        }
    }
}

function saveUserProfileDetails() {
    if (!currentUser) return;
    let phone = document.getElementById('profilePhone');
    let dept = document.getElementById('profileDept');
    let skills = document.getElementById('profileSkills');
    let bio = document.getElementById('profileBio');

    if (phone) currentUser.phone = phone.value.trim();
    if (dept) currentUser.department = dept.value.trim();
    if (skills) currentUser.skills = skills.value.trim();
    if (bio) currentUser.bio = bio.value.trim();

    saveCurrentData();
    updateSidebarProfile();
    showPopup("Profile details saved successfully!");
}

function uploadProfilePhotoDirect() {
    let input = document.getElementById('profilePhotoFile');
    let file = input.files[0];
    if (!file) return;

    let reader = new FileReader();
    reader.onload = (e) => {
        currentUser.photo = e.target.result;
        saveCurrentData();
        loadUserProfile();
        updateSidebarProfile();
        updateDashboardOverview();
        showPopup("Profile photo updated!");
    };
    reader.readAsDataURL(file);
}

function toggleProfile2FA() {
    let check = document.getElementById('profile2FACheck');
    if (check) {
        currentUser.twoFA = check.checked;
        saveCurrentData();
        showPopup(`2FA set to ${currentUser.twoFA ? 'Enabled' : 'Disabled'}`);
    }
}

// ==========================================================================
// AI CHATBOT & ASSISTANT
// ==========================================================================
function sendChat() {
    let input = document.getElementById('chatInput');
    let text = input.value.trim();
    if (!text) return;

    let chatBody = document.getElementById('chatBody');
    chatBody.innerHTML += `<div class="chat-msg"><strong>You:</strong> ${text}</div>`;

    let t = text.toLowerCase();
    let reply = '🤖 I am your WorkGrid AI Assistant. You can command me to: "add task [Title]", "add project [Name]", "my tasks", "kanban", "members", "analytics", "files", "theme", "pdf report", or "invite code".';

    // Executable Commands
    if (t.startsWith('add task ') || t.startsWith('create task ')) {
        let taskTitle = text.substring(t.indexOf('task ') + 5).trim();
        if (taskTitle) {
            currentUser.tasks = currentUser.tasks || [];
            currentUser.tasks.push({
                id: 'task_' + Date.now(),
                title: taskTitle,
                member: 'Unassigned',
                priority: 'Normal',
                deadline: new Date().toISOString().split('T')[0],
                project: 'General',
                status: 'Pending',
                assignedBy: currentUser ? (currentUser.name + " (AI Assistant)") : 'AI Assistant',
                company: currentUser ? currentUser.company : 'WorkGrid',
                inviteCode: currentUser ? currentUser.inviteCode : 'WG-1001'
            });
            saveCurrentData();
            renderTasks();
            renderMyTasks();
            renderBoardTasks();
            updateDashboardOverview();
            reply = `⚡ Action executed! Created & assigned new task: "${taskTitle}".`;
        }
    } else if (t.startsWith('add project ') || t.startsWith('create project ')) {
        let projName = text.substring(t.indexOf('project ') + 8).trim();
        if (projName) {
            currentUser.projects = currentUser.projects || [];
            currentUser.projects.push({
                name: projName,
                client: 'Internal',
                priority: 'Normal',
                budget: 2500,
                startDate: new Date().toISOString().split('T')[0],
                endDate: new Date().toISOString().split('T')[0],
                progress: 15,
                owner: currentUser ? currentUser.name : 'Admin'
            });
            saveCurrentData();
            renderProjects();
            updateDashboardOverview();
            reply = `🚀 Action executed! Created new project: "${projName}".`;
        }
    } else if (t.includes('my task') || t.includes('show my task')) {
        quickOpen('my-tasks');
        reply = '👤 Navigated to "My Assigned Tasks" page!';
    } else if (t.includes('kanban') || t.includes('board')) {
        quickOpen('kanban-board');
        reply = '🎛️ Navigated to Enterprise Kanban Board!';
    } else if (t.includes('team') || t.includes('member') || t.includes('roster')) {
        quickOpen('members');
        reply = `👥 Navigated to Teams page! Active workspace members: ${currentUser.members ? currentUser.members.length : 0}.`;
    } else if (t.includes('analytic') || t.includes('report') || t.includes('sprint') || t.includes('velocity')) {
        quickOpen('sprint-reports');
        reply = '📊 Navigated to Automated Sprint Reports & Analytics!';
    } else if (t.includes('file') || t.includes('document')) {
        quickOpen('files');
        reply = '📁 Navigated to Project Files Directory!';
    } else if (t.includes('whiteboard') || t.includes('draw')) {
        quickOpen('whiteboard');
        reply = '🎨 Navigated to Whiteboard Canvas!';
    } else if (t.includes('theme') || t.includes('mode')) {
        toggleTheme();
        reply = `🎨 Switched UI theme mode!`;
    } else if (t.includes('pdf') || t.includes('export')) {
        exportSprintReportPDF();
        reply = '📄 Generated printable Executive Sprint PDF Report!';
    } else if (t.includes('code') || t.includes('invite')) {
        reply = `🎟️ Company Group Invite Code: ${currentUser ? currentUser.inviteCode : 'WG-1001'}. Share this code so team members can join!`;
    }

    chatBody.innerHTML += `<div class="chat-msg" style="background:rgba(139,92,246,0.15); border:1px solid var(--purple);"><strong>AI:</strong> ${reply}</div>`;
    input.value = '';
    chatBody.scrollTop = chatBody.scrollHeight;
}

function checkChatEnter(e) {
    if (e.key === 'Enter') sendChat();
}

function minimizeChat() {
    document.getElementById('aiChatbot').classList.toggle('minimized');
}

function closeChat() {
    document.getElementById('aiChatbot').style.display = 'none';
    document.getElementById('chatOpenBtn').style.display = 'block';
}

function openChat() {
    document.getElementById('aiChatbot').style.display = 'block';
    document.getElementById('aiChatbot').classList.remove('minimized');
    document.getElementById('chatOpenBtn').style.display = 'none';
}

function triggerAITaskSuggestions() {
    let title = document.getElementById('taskTitle').value.trim();
    if (!title) {
        showPopup("Type a task title first!");
        return;
    }

    currentUser.tasks = currentUser.tasks || [];
    currentUser.tasks.push({
        title,
        member: document.getElementById('taskMember').value || 'Unassigned',
        priority: document.getElementById('taskPriority').value || 'Normal',
        deadline: document.getElementById('taskDeadline').value || '',
        project: document.getElementById('taskProjectSelect').value || 'General',
        status: 'Pending'
    });

    document.getElementById('taskTitle').value = '';
    saveCurrentData();
    renderTasks();
    renderMyTasks();
    renderBoardTasks();
    showPopup("Task created with AI suggestion!");
}

function triggerAIProjectSummary() {
    if (activeProjectIndex === -1) return;
    let p = currentUser.projects[activeProjectIndex];
    alert(`🤖 AI Summary for "${p.name}":\n\nOwner: ${p.owner}\nProgress: ${p.progress}% completed.\nTimeline Status: Target runs from ${p.startDate || 'N/A'} to ${p.endDate || 'N/A'}.\nBudget Ceiling: $${p.budget || 0}.`);
}

// ==========================================================================
// THEME & INITIALIZATION SETUP
// ==========================================================================
function applySavedTheme() {
    let theme = localStorage.getItem('workgridTheme') || localStorage.getItem('nextegixTheme');
    if (theme === 'light') {
        document.body.classList.add('light-theme');
    } else {
        document.body.classList.remove('light-theme');
    }
}

function toggleTheme() {
    document.body.classList.toggle('light-theme');
    let theme = document.body.classList.contains('light-theme') ? 'light' : 'dark';
    localStorage.setItem('workgridTheme', theme);
    showPopup(`Switched to ${theme.toUpperCase()} mode.`);
}

function toggleSidebarCollapse() {
    let sidebar = document.getElementById('sidebar');
    let main = document.getElementById('mainContentArea');
    if (sidebar) sidebar.classList.toggle('collapsed');
    if (main) main.classList.toggle('collapsed-layout');
}

function toggleMobileSidebar() {
    let sidebar = document.getElementById('sidebar');
    let overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.toggle('mobile-show');
    if (overlay) overlay.classList.toggle('active');
}

function scrollToSection(id) {
    let elem = document.getElementById(id);
    if (elem) elem.scrollIntoView({ behavior: 'smooth' });
}

function switchPreview(id) {
    let buttons = document.querySelectorAll('.preview-tab');
    buttons.forEach(b => b.classList.remove('active'));
    
    let activeBtn = document.querySelector(`.preview-tab[onclick*="${id}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    let items = document.querySelectorAll('.preview-item');
    items.forEach(i => i.classList.remove('active'));
    
    let target = document.getElementById(id);
    if (target) target.classList.add('active');
}

function setupPhotoDropZones() {
    let signupZone = document.getElementById('signupDropZone');
    let signupFile = document.getElementById('signupPhotoFile');
    if (signupZone && signupFile) {
        signupZone.addEventListener('click', () => signupFile.click());
        signupFile.addEventListener('change', () => {
            let file = signupFile.files[0];
            if (!file) return;
            let reader = new FileReader();
            reader.onload = (e) => {
                let hidden = document.getElementById('signupPhoto');
                let preview = document.getElementById('signupPhotoPreview');
                let container = document.getElementById('signupPhotoPreviewContainer');
                let text = document.getElementById('signupDropZoneText');

                if (hidden) hidden.value = e.target.result;
                if (preview) preview.src = e.target.result;
                if (container) container.style.display = 'flex';
                if (text) text.style.display = 'none';
            };
            reader.readAsDataURL(file);
        });
    }

    let removeBtn = document.getElementById('btnRemoveSignupPhoto');
    if (removeBtn) {
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            let hidden = document.getElementById('signupPhoto');
            let container = document.getElementById('signupPhotoPreviewContainer');
            let text = document.getElementById('signupDropZoneText');

            if (hidden) hidden.value = '';
            if (container) container.style.display = 'none';
            if (text) text.style.display = 'block';
        });
    }

    let profileZone = document.getElementById('profilePhotoZone');
    let profileFile = document.getElementById('profilePhotoFile');
    if (profileZone && profileFile) {
        profileZone.addEventListener('click', () => profileFile.click());
    }

    let memberZone = document.getElementById('memberDropZone');
    let memberFile = document.getElementById('memberPhotoFile');
    if (memberZone && memberFile) {
        memberZone.addEventListener('click', () => memberFile.click());
        memberFile.addEventListener('change', () => {
            let file = memberFile.files[0];
            if (!file) return;
            let reader = new FileReader();
            reader.onload = (e) => {
                let hidden = document.getElementById('memberPhoto');
                let text = document.getElementById('memberDropZoneText');
                if (hidden) hidden.value = e.target.result;
                if (text) text.innerText = `✓ ${file.name.slice(0,10)}...`;
            };
            reader.readAsDataURL(file);
        });
    }
}

function setupLoginEmailSuggestions() {
    let input = document.getElementById("loginEmail");
    let box = document.getElementById("loginEmailSuggestions");
    if (!input || !box) return;

    input.addEventListener("focus", () => {
        let list = JSON.parse(localStorage.getItem("workgridAutocompletes")) || JSON.parse(localStorage.getItem("nextegixAutocompletes")) || [];
        if (list.length === 0) return;
        box.innerHTML = "";
        list.forEach(email => {
            let div = document.createElement("div");
            div.className = "email-suggestion-item";
            div.innerText = email;
            div.addEventListener("click", () => {
                input.value = email;
                box.style.display = "none";
                let creds = JSON.parse(localStorage.getItem("workgridStoredCredentials")) || JSON.parse(localStorage.getItem("nextegixStoredCredentials")) || {};
                let pwd = document.getElementById("loginPassword");
                if (pwd && creds[email]) pwd.value = creds[email];
            });
            box.appendChild(div);
        });
        box.style.display = "block";
    });

    document.addEventListener("click", (e) => {
        if (e.target !== input && e.target !== box) {
            box.style.display = "none";
        }
    });
}

// ==========================================================================
// WINDOW INITIALIZER
// ==========================================================================
window.addEventListener("load", function () {
    const savedEmail = localStorage.getItem("workgridLoggedInEmail") || localStorage.getItem("nextegixLoggedInEmail");
    const users = getUsers();

    applySavedTheme();

    if (savedEmail && users[savedEmail]) {
        currentUser = users[savedEmail];
        openDashboard();
    } else {
        goHome();
    }

    setupPhotoDropZones();
    setupFilesDropZone();
    setupLoginEmailSuggestions();
});
