import os
import base64
from playwright.sync_api import sync_playwright

icon_dir = r"C:\Users\Humberto\.vscode\extensions\ms-azuretools.vscode-azureresourcegroups-0.12.7\resources\azureIcons"
out_dir = r"c:\Users\Humberto\Aplicações\Blog\humberto-jezus\public\images"
os.makedirs(out_dir, exist_ok=True)

def get_b64(fname):
    fpath = os.path.join(icon_dir, fname)
    if os.path.exists(fpath):
        with open(fpath, "rb") as f:
            return "data:image/svg+xml;base64," + base64.b64encode(f.read()).decode("utf-8")
    return ""

icon_storage = get_b64("StorageAccounts.svg")
icon_rg = get_b64("ResourceGroup.svg")
icon_identity = get_b64("ManagedIdentityUserAssignedIdentities.svg")

svg_content = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 620" width="1140" height="620" style="background:#ffffff; font-family: Segoe UI, -apple-system, Arial, sans-serif;">
  <defs>
    <marker id="ms-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#1e293b"/>
    </marker>
  </defs>

  <!-- Title -->
  <text x="570" y="42" font-size="20" font-weight="700" fill="#1e293b" text-anchor="middle">Azure Blob Storage Object Replication</text>
  <text x="570" y="64" font-size="12.5" fill="#64748b" text-anchor="middle">Asynchronous Block Blob Replication (Same-Tenant &amp; Cross-Tenant)</text>

  <!-- Source Region Boundary -->
  <rect x="60" y="100" width="360" height="370" rx="8" fill="none" stroke="#0078d4" stroke-width="1.8" stroke-dasharray="6,5"/>
  <text x="80" y="125" font-size="12.5" font-weight="700" fill="#0078d4">Source Region: Brazil South</text>
  <g transform="translate(80, 435)">
    <image href="{icon_rg}" x="0" y="-8" width="18" height="18"/>
    <text x="24" y="6" font-size="11" font-weight="600" fill="#64748b">rg-objrep-lab-brs-01</text>
  </g>

  <!-- Source Storage Account -->
  <rect x="95" y="155" width="290" height="250" rx="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/>
  <image href="{icon_storage}" x="215" y="175" width="50" height="50"/>
  <text x="240" y="245" font-size="13.5" font-weight="700" fill="#1e293b" text-anchor="middle">stobjrepsrcbrs01</text>
  <text x="240" y="263" font-size="11" fill="#64748b" text-anchor="middle">StorageV2 (Standard_LRS)</text>
  <rect x="125" y="285" width="230" height="34" rx="5" fill="#e0f2fe" stroke="#0284c7" stroke-width="1"/>
  <text x="240" y="306" font-size="11.5" font-weight="700" fill="#0369a1" text-anchor="middle">Container: source-data</text>
  <text x="240" y="346" font-size="10.5" font-weight="600" fill="#059669" text-anchor="middle">✓ Blob Versioning: Enabled</text>
  <text x="240" y="366" font-size="10.5" font-weight="600" fill="#059669" text-anchor="middle">✓ Blob Change Feed: Enabled</text>

  <!-- Destination 1: Same-Tenant -->
  <rect x="650" y="100" width="430" height="185" rx="8" fill="none" stroke="#0078d4" stroke-width="1.8" stroke-dasharray="6,5"/>
  <text x="670" y="125" font-size="12.5" font-weight="700" fill="#0078d4">Destination (Same-Tenant): East US 2</text>
  <image href="{icon_storage}" x="685" y="150" width="44" height="44"/>
  <text x="745" y="168" font-size="13" font-weight="700" fill="#1e293b">stobjrepdsteus201</text>
  <text x="745" y="185" font-size="11" fill="#64748b">rg-objrep-lab-eus2-01 | Versioning: Enabled</text>
  <rect x="685" y="210" width="360" height="32" rx="5" fill="#ecfdf5" stroke="#10b981" stroke-width="1"/>
  <text x="865" y="230" font-size="11.5" font-weight="700" fill="#065f46" text-anchor="middle">Container: destination-data (Block Blobs)</text>

  <!-- Destination 2: Cross-Tenant -->
  <rect x="650" y="315" width="430" height="185" rx="8" fill="none" stroke="#7c3aed" stroke-width="1.8" stroke-dasharray="6,5"/>
  <text x="670" y="340" font-size="12.5" font-weight="700" fill="#7c3aed">Destination (Cross-Tenant): External Tenant B</text>
  <image href="{icon_storage}" x="685" y="365" width="44" height="44"/>
  <text x="745" y="383" font-size="13" font-weight="700" fill="#1e293b">stobjrepdstext01</text>
  <text x="745" y="400" font-size="11" fill="#64748b">Allow cross-tenant replication: Enabled</text>
  <rect x="685" y="425" width="360" height="32" rx="5" fill="#faf5ff" stroke="#a855f7" stroke-width="1"/>
  <text x="865" y="445" font-size="11.5" font-weight="700" fill="#6b21a8" text-anchor="middle">Container: destination-data (policy.json)</text>

  <!-- Arrows -->
  <path d="M 385 260 L 510 260 L 510 192 L 642 192" fill="none" stroke="#1e293b" stroke-width="1.8" marker-end="url(#ms-arrow)"/>
  <g transform="translate(510, 192)">
    <rect x="-78" y="-11" width="156" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
    <text x="0" y="4" font-size="10.5" font-weight="700" fill="#0284c7" text-anchor="middle">Async Replication (Rule 1)</text>
  </g>

  <path d="M 385 305 L 510 305 L 510 410 L 642 410" fill="none" stroke="#1e293b" stroke-width="1.8" stroke-dasharray="5,4" marker-end="url(#ms-arrow)"/>
  <g transform="translate(510, 410)">
    <rect x="-82" y="-11" width="164" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
    <text x="0" y="4" font-size="10.5" font-weight="700" fill="#7c3aed" text-anchor="middle">Cross-Tenant (policy.json)</text>
  </g>

  <!-- Official Microsoft Azure Logo Bottom Left -->
  <g transform="translate(60, 555)">
    <rect x="0" y="0" width="11" height="11" fill="#f25022"/>
    <rect x="13" y="0" width="11" height="11" fill="#7fba00"/>
    <rect x="0" y="13" width="11" height="11" fill="#00a4ef"/>
    <rect x="13" y="13" width="11" height="11" fill="#ffb900"/>
    <text x="32" y="11" font-size="13.5" font-weight="700" fill="#1e293b">Microsoft</text>
    <text x="32" y="24" font-size="13.5" font-weight="400" fill="#475569">Azure</text>
  </g>
</svg>"""

temp_html = os.path.join(out_dir, "temp_objrep.html")
with open(temp_html, "w", encoding="utf-8") as f:
    f.write(f'<!DOCTYPE html><html><body style="margin:0;padding:20px;background:#fff;">{svg_content}</body></html>')

png_file = os.path.join(out_dir, "object-replication-architecture.png")
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1180, "height": 660}, device_scale_factor=2)
    page.goto("file:///" + temp_html.replace(os.sep, "/"))
    page.screenshot(path=png_file, full_page=True)
    browser.close()

os.remove(temp_html)
print("Generated:", png_file)
