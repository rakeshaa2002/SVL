const fs = require('fs');

let jsx = fs.readFileSync('src/pages/admin/UseradminPage.jsx', 'utf8');

jsx = jsx.replace(/style=\{\{\s*fontSize:\s*"1\.2rem"\s*\}\}/g, 'className="icon-lg"');
jsx = jsx.replace(/style=\{\{\s*borderRadius:\s*12\s*\}\}/g, 'className="admin-card"');

jsx = jsx.replace(/className="card border-0 shadow-sm mb-4 bg-white" className="admin-card"/g, 'className="card border-0 shadow-sm mb-4 bg-white admin-card"');
jsx = jsx.replace(/className="card border-0 shadow-sm bg-white" className="admin-card"/g, 'className="card border-0 shadow-sm bg-white admin-card"');

jsx = jsx.replace(/style=\{\{\s*fontSize:\s*"1\.3rem"\s*\}\}/g, 'className="admin-page-title"');
jsx = jsx.replace(/style=\{\{\s*fontSize:\s*"0\.85rem"\s*\}\}/g, 'className="admin-breadcrumb"');
jsx = jsx.replace(/style=\{\{\s*backgroundColor:\s*"#3b82f6",\s*borderColor:\s*"#3b82f6",\s*fontWeight:\s*"600",\s*padding:\s*"10px 20px",\s*borderRadius:\s*"10px",\s*fontSize:\s*"0\.9rem"\s*\}\}/g, '');
jsx = jsx.replace(/className="btn btn-primary d-flex align-items-center gap-2"/g, 'className="btn btn-admin-primary d-flex align-items-center gap-2"');

jsx = jsx.replace(/style=\{\{\s*fontSize:\s*"1\.1rem"\s*\}\}/g, 'className="icon-md"');
jsx = jsx.replace(/style=\{\{\s*borderBottomLeftRadius:\s*0,\s*borderBottomRightRadius:\s*0\s*\}\}/g, 'className="nav-link-tab"');

jsx = jsx.replace(/className=\{\(`nav-link border-0 text-capitalize \$\{activeTab === tab \? "active bg-white fw-bold text-primary" : "text-muted"\}\`\)\}\s*type="button"\s*className="nav-link-tab"/g, 'className={`nav-link nav-link-tab border-0 text-capitalize ${activeTab === tab ? "active bg-white fw-bold text-primary" : "text-muted"}`} type="button"');

jsx = jsx.replace(/className="d-flex align-items-center flex-shrink-0 filter-search-container"\s*style=\{\{\s*width:\s*"260px"\s*\}\}/g, 'className="d-flex align-items-center flex-shrink-0 filter-search-container"');
jsx = jsx.replace(/style=\{\{\s*fontSize:\s*"0\.8rem"\s*\}\}/g, 'className="icon-sm"');
jsx = jsx.replace(/style=\{\{\s*minWidth:\s*180\s*\}\}/g, 'className="dropdown-menu-min-180"');

jsx = jsx.replace(/style=\{\{\s*width:\s*40\s*\}\}/g, 'className="w-40px"');
jsx = jsx.replace(/<th className="ps-4"\s*style=\{\{\s*width:\s*"50px"\s*\}\}>/g, '<th className="ps-4 w-50px">');
jsx = jsx.replace(/style=\{\{\s*letterSpacing:\s*"0\.5px"\s*\}\}/g, 'className="tracking-wide"');

// Pagination buttons
jsx = jsx.replace(/style=\{\{\s*width:\s*32,\s*height:\s*32,\s*borderRadius:\s*6\s*\}\}/g, 'className="btn-pagination-square"');
jsx = jsx.replace(/className="btn-pagination-arrow btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"\s*className="btn-pagination-square"/g, 'className="btn-pagination-arrow btn-pagination-square btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"');

jsx = jsx.replace(/style=\{\{\s*width:\s*32,\s*height:\s*32,\s*borderRadius:\s*6,\s*fontWeight:\s*"500",\s*backgroundColor:\s*page\s*===\s*i\s*\?\s*"#3b82f6"\s*:\s*undefined\s*\}\}/g, '');
jsx = jsx.replace(/className=\{\`btn-pagination-num btn btn-sm border-0 \$\{page === i \? 'btn-primary text-white' : 'btn-light'\}\`\}\s*onClick/g, 'className={`btn-pagination-num btn-pagination-square btn btn-sm border-0 ${page === i ? "btn-primary text-white" : "btn-light"}`} onClick');

jsx = jsx.replace(/style=\{\{\s*width:\s*32,\s*height:\s*32,\s*borderRadius:\s*6,\s*fontWeight:\s*"500",\s*backgroundColor:\s*pendingPage\s*===\s*i\s*\?\s*"#3b82f6"\s*:\s*undefined\s*\}\}/g, '');
jsx = jsx.replace(/className=\{\`btn-pagination-num btn btn-sm border-0 \$\{pendingPage === i \? 'btn-primary text-white' : 'btn-light'\}\`\}\s*onClick/g, 'className={`btn-pagination-num btn-pagination-square btn btn-sm border-0 ${pendingPage === i ? "btn-primary text-white" : "btn-light"}`} onClick');

jsx = jsx.replace(/style=\{\{\s*maxWidth:\s*"180px",\s*borderRadius:\s*"6px"\s*\}\}/g, 'className="select-role-assign"');
jsx = jsx.replace(/className="form-select form-select-sm"\s*className="select-role-assign"/g, 'className="form-select form-select-sm select-role-assign"');

jsx = jsx.replace(/style=\{\{\s*borderRadius:\s*"10px"\s*\}\}/g, 'className="table-card-rounded"');
jsx = jsx.replace(/className="table-responsive card border shadow-none mb-3"\s*className="table-card-rounded"/g, 'className="table-responsive card border shadow-none mb-3 table-card-rounded"');
jsx = jsx.replace(/className="table-responsive card border shadow-none"\s*className="table-card-rounded"/g, 'className="table-responsive card border shadow-none table-card-rounded"');

jsx = jsx.replace(/style=\{\{\s*borderRadius:\s*"8px"\s*\}\}/g, 'className="border-rad-8"');
jsx = jsx.replace(/className="btn btn-sm btn-danger px-3"\s*className="border-rad-8"/g, 'className="btn btn-sm btn-danger px-3 border-rad-8"');

jsx = jsx.replace(/style=\{\{\s*borderRadius:\s*8,\s*height:\s*38,\s*color:\s*"#475569",\s*fontWeight:\s*"500"\s*\}\}/g, '');
jsx = jsx.replace(/className="btn btn-white border d-flex align-items-center gap-2 dropdown-toggle"\s*type="button"\s*data-bs-toggle="dropdown"\s*aria-expanded="false"/g, 'className="btn btn-white border d-flex align-items-center gap-2 dropdown-toggle btn-download-export" type="button" data-bs-toggle="dropdown" aria-expanded="false"');

fs.writeFileSync('src/pages/admin/UseradminPage.jsx', jsx);
console.log('Script done!');
