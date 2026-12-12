/** Web portal for the Trạm MKT operations dashboard. */
function doGet() {
  var template = HtmlService.createTemplateFromFile('OperationsPortal');
  template.googleClientId = props_().getProperty('GOOGLE_CLIENT_ID') || '';
  return template.evaluate().setTitle('Trạm MKT | Vận hành').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function setupPortal() {
  var ss = portalBook_();
  var specs = {
    'Work': ['ID','Tiêu đề','Ngày','Giờ','Loại việc','Thương hiệu','Người phụ trách','Email phụ trách','Trạng thái','Ghi chú','Google Event ID','Người tạo'],
    'Expense_Input': ['Date','Category','Brand','Amount (VND)','Notes','Recorded by'],
    'PortalMembers': ['Email','Tên hiển thị','Vai trò','Đang hoạt động']
  };
  Object.keys(specs).forEach(function(name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.getRange(1,1,1,specs[name].length).setValues([specs[name]]);
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,specs[name].length).setBackground('#202631').setFontColor('#ffffff').setFontWeight('bold');
  });
  var crm=ss.getSheetByName('CRM_Input');
  if(!crm) { crm=ss.insertSheet('CRM_Input'); crm.getRange(1,1,1,17).setValues([['Created date','Brand','Lead ID','Lead name','Lead source','Status','Owner','Contacted at','Booked meeting','Closed won','Revenue (VND)','Notes','Industry','Contact','Email','Owner email','Next contact']]); crm.setFrozenRows(1); }
  else { var crmHeaders=crm.getRange(1,1,1,Math.max(12,crm.getLastColumn())).getValues()[0]; var additions={13:'Industry',14:'Contact',15:'Email',16:'Owner email',17:'Next contact'}; Object.keys(additions).forEach(function(k){var col=Number(k);if(!crmHeaders[col-1])crm.getRange(1,col).setValue(additions[k]);}); }
  if(!ss.getSheetByName('Revenue_Input')) {var rev=ss.insertSheet('Revenue_Input');rev.getRange(1,1,1,10).setValues([['Date','Brand','Transaction ID','Customer ID','Product / service','Channel','Order status','Gross revenue (VND)','Refund (VND)','Net revenue (VND)']]);rev.setFrozenRows(1);}
  var props=props_();
  if (!props.getProperty('WORK_CALENDAR_ID')) { var cal=CalendarApp.createCalendar('Trạm MKT - Lịch công việc'); props.setProperty('WORK_CALENDAR_ID',cal.getId()); }
  return 'Portal tabs and the Trạm work calendar are ready. Configure GOOGLE_CLIENT_ID, ADMIN_EMAILS, STAFF_EMAILS and PORTAL_SPREADSHEET_ID in Script Properties.';
}

function loginWithGoogle(idToken) {
  if (!idToken || String(idToken).length > 10000) throw new Error('Đăng nhập Google không hợp lệ.');
  var clientId = props_().getProperty('GOOGLE_CLIENT_ID');
  if (!clientId) throw new Error('Admin cần cấu hình GOOGLE_CLIENT_ID trước khi mở cổng đăng nhập.');
  var response = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), {muteHttpExceptions:true});
  if (response.getResponseCode() !== 200) throw new Error('Google không xác thực được tài khoản này.');
  var claims = JSON.parse(response.getContentText());
  var email = String(claims.email || '').trim().toLowerCase();
  var validAud = String(claims.aud || '') === String(clientId);
  var verified = String(claims.email_verified) === 'true';
  var issuerOk = ['accounts.google.com','https://accounts.google.com'].indexOf(String(claims.iss || '')) >= 0;
  if (!email || !validAud || !verified || !issuerOk || Number(claims.exp || 0) * 1000 < Date.now()) throw new Error('Phiên đăng nhập Google không hợp lệ.');
  var role = portalRole_(email);
  if (!role) throw new Error('Tài khoản Google này chưa được Admin cấp quyền vào Trạm.');
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('portal:' + token, email, 14400);
  return {token:token, user:{email:email, name:String(claims.name || email.split('@')[0]), role:role}};
}

function portalRole_(email) {
  var normalized = String(email || '').toLowerCase();
  var admins = portalEmails_('ADMIN_EMAILS');
  var legacyAdmin = String(props_().getProperty('ADMIN_EMAIL') || '').trim().toLowerCase();
  if (admins.indexOf(normalized) >= 0 || normalized === legacyAdmin) return 'admin';
  var staff = portalEmails_('STAFF_EMAILS');
  if (staff.indexOf(normalized) >= 0) return 'staff';
  var ssid = props_().getProperty('PORTAL_SPREADSHEET_ID') || props_().getProperty('SPREADSHEET_ID');
  if (ssid) {
    var sh = SpreadsheetApp.openById(ssid).getSheetByName('PortalMembers');
    if (sh && sh.getLastRow() > 1) {
      var rows = sh.getRange(2,1,sh.getLastRow()-1,4).getValues();
      for (var i=0;i<rows.length;i++) if (String(rows[i][0]).toLowerCase()===normalized && rows[i][3]!==false && String(rows[i][3]).toLowerCase()!=='false') {
        var r=String(rows[i][2]||'').toLowerCase(); if (r==='admin'||r==='staff') return r;
      }
    }
  }
  return '';
}
function portalEmails_(key) { return String(props_().getProperty(key)||'').split(/[;,\s]+/).map(function(x){return x.trim().toLowerCase();}).filter(Boolean); }
function portalSession_(token) {
  var cache=CacheService.getScriptCache();
  var email=token ? cache.get('portal:'+String(token)) : '';
  var role=email ? portalRole_(email) : '';
  if (!email || !role) throw new Error('Phiên đã hết hạn hoặc tài khoản đã bị thu hồi. Vui lòng đăng nhập lại.');
  return {email:email,role:role};
}
function requireAdmin_(session) { if (session.role!=='admin') throw new Error('Bạn không có quyền truy cập dữ liệu này.'); }
function portalBook_(){var id=props_().getProperty('PORTAL_SPREADSHEET_ID');return id?SpreadsheetApp.openById(id):book_();}
function portalSheet_(name) { var sh=portalBook_().getSheetByName(name); if(!sh) throw new Error('Chưa khởi tạo dữ liệu Portal. Admin hãy chạy setupPortal().'); return sh; }
function portalMemberName_(email){var sh=portalSheet_('PortalMembers');if(sh.getLastRow()<2)return '';var rows=sh.getRange(2,1,sh.getLastRow()-1,4).getValues();for(var i=0;i<rows.length;i++)if(String(rows[i][0]).toLowerCase()===String(email).toLowerCase())return String(rows[i][1]||'');return '';}
function portalRows_(name) { var sh=portalSheet_(name), n=sh.getLastRow(); if(n<2)return []; return sh.getRange(2,1,n-1,sh.getLastColumn()).getValues(); }
function portalDate_(d) { return Utilities.formatDate(d,APP.tz,'yyyy-MM-dd'); }
function portalTime_(d) { return Utilities.formatDate(d,APP.tz,'HH:mm'); }
function portalDashboard(token) {
  var s=portalSession_(token), now=new Date(), from=new Date(now.getTime()-86400000), to=new Date(now.getTime()+14*86400000), displayName=portalMemberName_(s.email);
  var events=portalCalendar_().getEvents(from,to).map(function(e){return {id:e.getId(),title:e.getTitle(),start:e.getStartTime().toISOString(),end:e.getEndTime().toISOString(),description:e.getDescription()||''};});
  var work=portalRows_('Work').filter(function(r){return s.role==='admin'||String(r[7]).toLowerCase()===s.email;}).map(function(r){return {id:r[0],title:r[1],date:r[2] instanceof Date?portalDate_(r[2]):String(r[2]),time:r[3] instanceof Date?portalTime_(r[3]):String(r[3]),type:r[4],brand:r[5],owner:r[6],status:r[8],notes:r[9]};});
  var crm=portalRows_('CRM_Input').filter(function(r){return s.role==='admin'||String(r[15]||'').toLowerCase()===s.email||!!displayName&&String(r[6]||'').toLowerCase()===displayName.toLowerCase();}).map(function(r){return {name:r[3],industry:r[12],contact:r[13],email:r[14],status:r[5],owner:r[6],nextContact:r[16] instanceof Date?portalDate_(r[16]):String(r[16]||''),notes:r[11]};});
  var cms=book_().getSheetByName('Content'); var content=[]; if(cms&&cms.getLastRow()>1)content=cms.getRange(2,1,cms.getLastRow()-1,cms.getLastColumn()).getValues().slice(-20).reverse().map(function(r){return {date:r[1] instanceof Date?portalDate_(r[1]):String(r[1]),time:r[2] instanceof Date?portalTime_(r[2]):String(r[2]),title:r[5],brand:r[3],status:r[11],owner:''};});
  var result={user:{email:s.email,name:displayName||s.email.split('@')[0],role:s.role},events:events,work:work,crm:crm,content:content};
  if(s.role==='admin') {
    var revenueRows=portalRows_('Revenue_Input'), expenseRows=portalRows_('Expense_Input'), revenue=0,expense=0,monthKey=Utilities.formatDate(now,APP.tz,'yyyy-MM');
    revenueRows.forEach(function(r){var dateVal=r[0] instanceof Date?portalDate_(r[0]):String(r[0]||'');if(dateVal.slice(0,7)===monthKey){var net=Number(r[9]);revenue+=Number.isFinite(net)&&net!==0?net:Math.max(0,(Number(r[7])||0)-(Number(r[8])||0));}});
    expenseRows.forEach(function(r){var dateVal=r[0] instanceof Date?portalDate_(r[0]):String(r[0]||'');if(dateVal.slice(0,7)===monthKey)expense+=Number(r[3])||0;});
    var financeRows=[];revenueRows.slice(-30).forEach(function(r){financeRows.push({date:r[0] instanceof Date?portalDate_(r[0]):String(r[0]),type:'Thu',category:r[4],client:r[3],amount:(Number(r[9])||0)||Math.max(0,(Number(r[7])||0)-(Number(r[8])||0)),note:r[5]});});expenseRows.slice(-30).forEach(function(r){financeRows.push({date:r[0] instanceof Date?portalDate_(r[0]):String(r[0]),type:'Chi',category:r[1],client:r[2],amount:Number(r[3])||0,note:r[4]});});
    financeRows.sort(function(a,b){return String(b.date).localeCompare(String(a.date));});
    result.finance={revenue:revenue,expense:expense,profit:revenue-expense,rows:financeRows.slice(0,30)};
  }
  return result;
}
function createPortalEvent(token, input) {
  var s=portalSession_(token), x=input||{}, title=String(x.title||'').trim();
  if(!title||title.length>180)throw new Error('Tên công việc cần từ 1 đến 180 ký tự.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||''))||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time||'')))throw new Error('Ngày hoặc giờ chưa hợp lệ.');
  var d=new Date(String(x.date)+'T'+String(x.time)+':00+07:00'); if(!Number.isFinite(d.getTime()))throw new Error('Ngày giờ không hợp lệ.');
  var end=new Date(d.getTime()+Math.max(15,Math.min(480,Number(x.duration)||30))*60000);
  var type=['Đăng bài','Khách hàng','Nội bộ','Deadline'].indexOf(String(x.type))>=0?String(x.type):'Nội bộ';
  var description=['Loại: '+type,'Thương hiệu: '+String(x.brand||'Trạm MKT'),'Phụ trách: '+String(x.owner||s.email),'Ghi chú: '+String(x.notes||'')].join('\n');
  var ownerEmail=s.role==='admin'?String(x.ownerEmail||s.email).trim().toLowerCase():s.email; var owner=s.role==='admin'?String(x.owner||ownerEmail):s.email; var sh=portalSheet_('Work'),row=sh.getLastRow()+1,id=Utilities.getUuid(); sh.appendRow([id,title,String(x.date),String(x.time),type,String(x.brand||'Trạm MKT'),owner,ownerEmail,'Đang làm',String(x.notes||''),'',s.email]); var ev=portalCalendar_().createEvent(title,d,end,{description:description}); sh.getRange(row,11).setValue(ev.getId());
  return {id:ev.getId(),title:title};
}
function portalCalendar_( ){ var id=props_().getProperty('WORK_CALENDAR_ID'); if(!id) throw new Error('Admin hãy chạy setupPortal() để tạo lịch công việc Trạm.'); var cal=CalendarApp.getCalendarById(id); if(!cal) throw new Error('Không tìm thấy lịch công việc Trạm. Kiểm tra WORK_CALENDAR_ID.'); return cal; }
function portalCalendarEvents(token,fromIso,toIso) { portalSession_(token); var from=new Date(fromIso),to=new Date(toIso); if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||to<=from||to-from>40*86400000)throw new Error('Khoảng thời gian lịch không hợp lệ.'); return portalCalendar_().getEvents(from,to).map(function(e){return {id:e.getId(),title:e.getTitle(),start:e.getStartTime().toISOString(),end:e.getEndTime().toISOString(),description:e.getDescription()||''};}); }
function createCrmRecord(token,input) { var s=portalSession_(token),x=input||{},name=String(x.name||'').trim();if(!name||name.length>160)throw new Error('Tên khách hàng cần từ 1 đến 160 ký tự.');var ownerEmail=s.role==='admin'?String(x.ownerEmail||s.email).trim().toLowerCase():s.email;var owner=s.role==='admin'?String(x.owner||ownerEmail):portalMemberName_(s.email)||s.email;var sh=portalSheet_('CRM_Input');sh.appendRow([portalDate_(new Date()),String(x.brand||'Trạm MKT'),Utilities.getUuid(),name,String(x.source||''),'Lead mới',owner,'','Chưa đặt lịch','Chưa chốt',0,String(x.notes||''),String(x.industry||''),String(x.contact||''),String(x.email||''),ownerEmail,'']);return true; }
function portalFinance(token) { var s=portalSession_(token);requireAdmin_(s);return portalDashboard(token).finance.rows; }
function createFinanceRecord(token,input) { var s=portalSession_(token);requireAdmin_(s);var x=input||{},amount=Number(x.amount);if(!Number.isFinite(amount)||amount<=0)throw new Error('Số tiền phải lớn hơn 0.');if(['Thu','Chi'].indexOf(x.type)<0)throw new Error('Loại giao dịch không hợp lệ.');var date=String(x.date||portalDate_(new Date())),ss=portalBook_();if(x.type==='Thu'){var rev=ss.getSheetByName('Revenue_Input');rev.appendRow([date,String(x.brand||'Trạm MKT'),Utilities.getUuid(),String(x.client||''),String(x.category||''),'Web portal','Đã xác nhận',amount,0,amount]);}else{portalSheet_('Expense_Input').appendRow([date,String(x.category||''),String(x.brand||'Trạm MKT'),amount,String(x.note||''),s.email]);}return true; }
function portalLogout(token) { if(token)CacheService.getScriptCache().remove('portal:'+String(token)); return true; }
