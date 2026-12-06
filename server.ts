import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient, BlockBlobClient } from '@azure/storage-blob';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cleanEnv = (val?: string): string => {
  if (!val) return '';
  const stripped = val.trim().replace(/^["']|["']$/g, '').trim();
  if (!stripped || /^MY_[A-Z0-9_]+$/.test(stripped)) return '';
  return stripped;
};

const PORT = Number(process.env.PORT) || 3000;
const envEmail = cleanEnv(process.env.BLOG_ADMIN_EMAIL);
const ADMIN_EMAIL = (envEmail.includes('@') ? envEmail : 'humbertojezus@gmail.com').toLowerCase();
const ADMIN_PASSWORD = cleanEnv(process.env.BLOG_ADMIN_PASSWORD);
const SESSION_SECRET =
  cleanEnv(process.env.BLOG_SESSION_SECRET) ||
  crypto.createHash('sha256').update(`${ADMIN_EMAIL}:${process.env.GEMINI_API_KEY || 'local-dev-salt'}`).digest('hex');

const DATA_DIR =
  cleanEnv(process.env.BLOG_DATA_DIR) ||
  [path.resolve(process.cwd(), 'data'), path.resolve(__dirname, '../data'), path.resolve(__dirname, 'data')].find((p) =>
    fs.existsSync(p)
  ) ||
  path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'blog-db.json');
const AZURE_STORAGE_ACCOUNT_URL = cleanEnv(process.env.AZURE_STORAGE_ACCOUNT_URL);
const AZURE_STORAGE_CONTAINER = cleanEnv(process.env.AZURE_STORAGE_CONTAINER) || 'blog-data';
const AZURE_STORAGE_BLOB_NAME = 'blog-db.json';

interface StoredPost {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  imageUrl: string;
  date: string;
  readTime: string;
  author: string;
  authorUid: string;
  authorPhotoUrl?: string;
  language: 'pt' | 'en';
  createdAt: string;
  updatedAt: string;
}

interface StoredPage {
  id: string;
  title: string;
  subtitle?: string;
  content: string;
  showInNav?: boolean;
  isSystem?: boolean;
  homeConfig?: Record<string, unknown>;
  aboutConfig?: Record<string, unknown>;
  sections?: unknown[];
  updatedAt: string;
}

interface BlogDatabase {
  posts: StoredPost[];
  pages: Record<string, StoredPage>;
}

const DEFAULT_DB: BlogDatabase = {
  posts: [
    {
      id: 'azure-blob-object-replication-pt',
      title: 'Lab 01 - Configure Azure Blob Storage Object Replication (Same-Tenant & Cross-Tenant)',
      excerpt: 'Neste laboratório prático no padrão Microsoft Learn, você aprenderá a configurar Azure Blob Storage Object Replication (Same-Tenant e Cross-Tenant), comparar com AzCopy, Azure Data Factory e GRS, e validar a replicação assíncrona de Block Blobs.',
      content: '<h2>Lab introduction</h2><p>Neste laboratório, você aprende como configurar a replicação assíncrona de <strong>Block Blobs</strong> utilizando <strong>Azure Blob Storage Object Replication</strong> entre Storage Accounts no mesmo tenant e entre tenants externos (Cross-Tenant), além de entender quando escolher essa abordagem em vez de <strong>AzCopy</strong>, <strong>Azure Data Factory (ADF)</strong> ou <strong>GRS/RA-GRS</strong>.</p><p><strong>Estimated timing:</strong> 35 minutes</p><h2>Lab scenario (Cenário Corporativo Real)</h2><p>Imagine uma plataforma de e-commerce ou serviços financeiros operando em <strong>Brazil South (São Paulo)</strong> que armazena milhões de notas fiscais, contratos em PDF e logs de transações em uma Storage Account de produção. A empresa enfrenta três desafios simultâneos:</p><ul><li><strong>Latência e Compute Distribuído:</strong> O time de Data &amp; AI roda pipelines de processamento em <strong>East US 2 (Virgínia)</strong> (onde há maior disponibilidade e menor custo de GPUs/compute) e precisa ler esses arquivos localmente sem gerar tráfego de leitura concorrente na região de produção.</li><li><strong>FinOps (Otimização de Custos):</strong> Os arquivos replicados no destino precisam ser movidos automaticamente para a camada <em>Cool</em> ou <em>Archive</em> após 30 dias via <em>Lifecycle Management</em>, sem afetar a camada <em>Hot</em> da origem.</li><li><strong>Compartilhamento Externo (Cross-Tenant):</strong> Uma auditoria externa precisa receber apenas os arquivos da pasta <code>audit/</code> em sua própria assinatura e tenant do Microsoft Entra ID, sem acesso à Storage Account principal.</li></ul><h2>Comportamento Crítico: Arquivos Existentes, Deleções e Limitações</h2><p>Antes de ir para o laboratório, todo Arquiteto precisa dominar as regras de comportamento do <strong>Object Replication</strong> (muito cobradas em projetos reais e nos exames <strong>AZ-104 / AZ-305</strong>):</p><ul><li><strong>1. Arquivos Passados (Existentes antes da regra):</strong> Por padrão, ao criar a regra no modo <em>Only new objects</em>, o Object Replication <strong>só replica blobs criados ou modificados a partir do momento em que a regra é ativada</strong>. Se a Storage Account já possui arquivos antigos, você tem duas opções:<ul><li><strong>Opção A (Nativa no Portal):</strong> Na criação da regra, selecionar <em>Copy everything</em> (<code>minCreationTime: 1601-01-01T00:00:00Z</code>) para que o Azure varra e replique o histórico existente em segundo plano.</li><li><strong>Opção B (AzCopy para Grandes Volumes):</strong> Se você já possui Terabytes de dados antigos e precisa de velocidade máxima imediata, a melhor prática é fazer uma carga inicial rápida com <strong>AzCopy</strong> (<code>azcopy copy ... --recursive</code>) e deixar o Object Replication cuidando apenas dos novos arquivos dali em diante.</li></ul></li><li><strong>2. Deleções (Deletes NÃO são replicados):</strong> Se você apagar um blob na origem, <strong>ele NÃO será apagado no destino</strong>! O Object Replication replica apenas criações, atualizações e metadados (criando novas versões). Isso protege o destino contra exclusões acidentais ou ataques de ransomware, mas exige atenção caso você espere um espelho 1:1.</li><li><strong>3. Tipos de Blob e Filtros:</strong> Suporta exclusivamente <strong>Block Blobs</strong> (Page Blobs e Append Blobs são ignorados). Você pode usar <strong>Prefix Filters</strong> (ex: <code>invoices/2026/</code>) para replicar apenas subpastas específicas do container.</li><li><strong>4. RPO e Assincronicidade:</strong> A replicação é <strong>assíncrona</strong> e orientada ao <em>Blob Change Feed</em>. Não há um SLA fixo de tempo real (geralmente leva de segundos a poucos minutos dependendo do tamanho do objeto e da fila).</li></ul><h2>Job skills</h2><ul><li><strong>Task 1:</strong> Provisionar Storage Accounts (<code>StorageV2</code>) e containers no padrão CAF.</li><li><strong>Task 2:</strong> Habilitar <strong>Blob Versioning</strong> e <strong>Blob Change Feed</strong> (pré-requisitos obrigatórios).</li><li><strong>Task 3:</strong> Configurar <strong>Object Replication</strong> no mesmo tenant (Same-Tenant) e validar o status.</li><li><strong>Task 4:</strong> Configurar <strong>Object Replication Cross-Tenant</strong> utilizando política JSON.</li></ul><h2>Comparativo: Object Replication vs. AzCopy vs. Azure Data Factory vs. GRS</h2><table><thead><tr><th>Solução</th><th>Como Funciona</th><th>Quando Usar</th></tr></thead><tbody><tr><td><strong>Object Replication</strong></td><td>Replicação assíncrona nativa orientada a eventos (Change Feed) no nível de container.</td><td>Sincronização contínua de Block Blobs entre contas (Same-Tenant ou Cross-Tenant) com filtros por prefixo.</td></tr><tr><td><strong>AzCopy</strong></td><td>Utilitário CLI para cópia em lote sob demanda.</td><td>Migrações pontuais ou scripts agendados simples.</td></tr><tr><td><strong>Azure Data Factory (ADF)</strong></td><td>Serviço PaaS de ETL/ELT e orquestração de pipelines.</td><td>Quando há necessidade de <strong>transformar</strong> dados ou integrar múltiplas fontes (SQL, APIs, S3).</td></tr><tr><td><strong>GRS / RA-GRS</strong></td><td>Replicação geográfica gerenciada pela plataforma na conta inteira.</td><td>Disaster Recovery (DR) da Storage Account inteira contra falha regional.</td></tr></tbody></table><h2>Task 1: Provisionar Storage Accounts e Containers</h2><ol><li>Acesse o Azure Portal (<code>https://portal.azure.com</code>) e crie duas Storage Accounts <code>StorageV2</code> (<code>Standard_LRS</code>):</li></ol><table><thead><tr><th>Setting</th><th>Source (Origem)</th><th>Destination (Destino)</th></tr></thead><tbody><tr><td><strong>Resource Group</strong></td><td><code>rg-objrep-lab-brs-01</code></td><td><code>rg-objrep-lab-eus2-01</code></td></tr><tr><td><strong>Storage account name</strong></td><td><code>stobjrepsrcbrs01</code></td><td><code>stobjrepdsteus201</code></td></tr><tr><td><strong>Region</strong></td><td>Brazil South</td><td>East US 2</td></tr><tr><td><strong>Performance / Redundancy</strong></td><td>Standard / LRS</td><td>Standard / LRS</td></tr><tr><td><strong>Container</strong></td><td><code>source-data</code></td><td><code>destination-data</code></td></tr></tbody></table><p><em>Note:</em> Apenas <strong>Block Blobs</strong> são suportados pelo Object Replication (Page Blobs e Append Blobs não são replicados).</p><h2>Task 2: Habilitar Blob Versioning e Blob Change Feed</h2><ol><li>Na Storage Account de origem (<code>stobjrepsrcbrs01</code>), acesse <strong>Data management</strong> &gt; <strong>Data protection</strong>.</li><li>Marque <strong>Enable versioning for blobs</strong> e <strong>Enable blob change feed</strong> e clique em <strong>Save</strong>.</li><li>Na Storage Account de destino (<code>stobjrepdsteus201</code>), acesse <strong>Data management</strong> &gt; <strong>Data protection</strong>.</li><li>Marque <strong>Enable versioning for blobs</strong> e clique em <strong>Save</strong>.</li></ol><p><em>Did you know?</em> O <strong>Blob Change Feed</strong> na origem é o log imutável de alterações que dispara a replicação assíncrona; sem ele, o portal não permite criar a regra.</p><h2>Task 3: Configurar Object Replication (Same-Tenant)</h2><ol><li>Na origem (<code>stobjrepsrcbrs01</code>), vá em <strong>Data management</strong> &gt; <strong>Object replication</strong> &gt; <strong>+ Create replication rules</strong>.</li><li>Em <strong>Destination storage account</strong>, selecione <code>stobjrepdsteus201</code>.</li><li>Em <strong>Container pair</strong>, mapeie <code>source-data</code> &rarr; <code>destination-data</code> e clique em <strong>Save and create</strong>.</li><li>Faça upload de um arquivo em <code>source-data</code> e verifique o aparecimento automático em <code>destination-data</code> (o <em>Replication status</em> na origem mudará de <code>Pending</code> para <code>Complete</code>).</li></ol><h2>Task 4: Configurar Object Replication Cross-Tenant (Política JSON)</h2><ol><li><strong>Habilitar Cross-Tenant:</strong> Nas duas contas (Origem no Tenant A e Destino <code>stobjrepdstext01</code> no Tenant B), acesse <strong>Settings</strong> &gt; <strong>Configuration</strong>, altere <strong>Allow cross-tenant replication</strong> para <strong>Enabled</strong> e clique em <strong>Save</strong>.</li><li><strong>Gerar o JSON no Destino (Tenant B):</strong> Em <code>stobjrepdstext01</code> &gt; <strong>Object replication</strong> &gt; <strong>+ Create replication rules</strong>, informe o <em>Resource ID</em> da origem, mapeie os containers e baixe o arquivo <code>policy.json</code>:</li></ol><pre><code>{\n  "policyId": "default",\n  "sourceAccount": "/subscriptions/&lt;SUB_ORIGEM&gt;/resourceGroups/rg-objrep-lab-brs-01/providers/Microsoft.Storage/storageAccounts/stobjrepsrcbrs01",\n  "destinationAccount": "/subscriptions/&lt;SUB_DESTINO&gt;/resourceGroups/rg-objrep-lab-ext-01/providers/Microsoft.Storage/storageAccounts/stobjrepdstext01",\n  "rules": [\n    {\n      "ruleId": "00000000-0000-0000-0000-000000000000",\n      "sourceContainer": "source-data",\n      "destinationContainer": "destination-data",\n      "filters": { "prefixMatch": [] }\n    }\n  ]\n}</code></pre><ol start="3"><li><strong>Importar na Origem (Tenant A):</strong> Em <code>stobjrepsrcbrs01</code> &gt; <strong>Object replication</strong>, clique em <strong>Upload replication rules</strong>, envie o <code>policy.json</code> e clique em <strong>Save</strong>.</li></ol><h2>Cleanup your resources</h2><p>Para evitar custos após o laboratório, remova os Resource Groups criados:</p><pre><code>az group delete --name rg-objrep-lab-brs-01 --yes --no-wait\naz group delete --name rg-objrep-lab-eus2-01 --yes --no-wait</code></pre><h2>Learn more with self-paced training</h2><ul><li><a href="https://learn.microsoft.com/azure/storage/blobs/object-replication-overview" target="_blank" rel="noopener noreferrer">Object replication for block blobs (Microsoft Learn)</a></li><li><a href="https://learn.microsoft.com/azure/storage/blobs/object-replication-configure" target="_blank" rel="noopener noreferrer">Configure object replication (Microsoft Learn)</a></li><li><a href="https://learn.microsoft.com/azure/storage/blobs/object-replication-prevent" target="_blank" rel="noopener noreferrer">Prevent cross-tenant object replication (Microsoft Learn)</a></li></ul><h2>Key takeaways</h2><ul><li>Object Replication copia <strong>Block Blobs</strong> de forma assíncrona no nível de container com filtros por prefixo.</li><li>Exige <strong>Blob Versioning</strong> em ambas as contas e <strong>Blob Change Feed</strong> na origem.</li><li>Contas criadas após dez/2023 bloqueiam <strong>Cross-Tenant Replication</strong> por padrão (habilite em <em>Configuration</em> e use o <code>policy.json</code>).</li></ul>',
      category: 'Storage & Architecture',
      imageUrl: '/images/object-replication-architecture.png',
      date: '2026-12-06',
      readTime: '10 min de leitura',
      author: 'Humberto Jezus',
      authorUid: 'admin-humberto',
      language: 'pt',
      createdAt: '2026-12-06T12:10:00.000Z',
      updatedAt: '2026-12-06T12:10:00.000Z',
    },
    {
      id: 'azure-blob-object-replication-en',
      title: 'Lab 01 - Configure Azure Blob Storage Object Replication (Same-Tenant & Cross-Tenant)',
      excerpt: 'In this Microsoft Learn-style hands-on lab, learn how to configure Azure Blob Storage Object Replication (Same-Tenant and Cross-Tenant), compare it with AzCopy, Azure Data Factory, and GRS, and validate asynchronous Block Blob replication.',
      content: '<h2>Lab introduction</h2><p>In this lab, you learn how to configure asynchronous replication of <strong>Block Blobs</strong> using <strong>Azure Blob Storage Object Replication</strong> between Storage Accounts in the same tenant and across external tenants (Cross-Tenant), and when to choose it over <strong>AzCopy</strong>, <strong>Azure Data Factory (ADF)</strong>, or <strong>GRS/RA-GRS</strong>.</p><p><strong>Estimated timing:</strong> 35 minutes</p><h2>Lab scenario (Real-World Enterprise Scenario)</h2><p>Imagine an e-commerce or financial services platform operating in <strong>Brazil South (São Paulo)</strong> that stores millions of invoices, PDF contracts, and transaction logs in a production Storage Account. The organization faces three simultaneous challenges:</p><ul><li><strong>Latency &amp; Distributed Compute:</strong> The Data &amp; AI team runs processing pipelines in <strong>East US 2 (Virginia)</strong> (for better GPU/compute availability and lower cost) and needs to read those files locally without competing with production read IOPS.</li><li><strong>FinOps (Cost Optimization):</strong> Replicated files at the destination must automatically transition to <em>Cool</em> or <em>Archive</em> tiers after 30 days via <em>Lifecycle Management</em>, without impacting the <em>Hot</em> tier on the source.</li><li><strong>External Sharing (Cross-Tenant):</strong> An external auditing partner needs to receive only files under the <code>audit/</code> prefix in their own Microsoft Entra ID tenant, with zero access to the primary Storage Account.</li></ul><h2>Critical Behavior: Existing Blobs, Deletions, and Limitations</h2><p>Before starting the lab, every Cloud Architect must understand how <strong>Object Replication</strong> behaves in production (frequently tested in <strong>AZ-104 / AZ-305</strong>):</p><ul><li><strong>1. Existing (Historical) Blobs:</strong> By default, when using <em>Only new objects</em>, Object Replication <strong>only replicates blobs created or modified AFTER the rule is enabled</strong>. If your source account already has historical data, you have two options:<ul><li><strong>Option A (Native Portal):</strong> Select <em>Copy everything</em> (<code>minCreationTime: 1601-01-01T00:00:00Z</code>) when creating the rule so Azure backfills existing blobs asynchronously.</li><li><strong>Option B (AzCopy for Large Volumes):</strong> If you have Terabytes of existing data and need maximum initial speed, perform a fast initial seed with <strong>AzCopy</strong> (<code>azcopy copy ... --recursive</code>) and let Object Replication handle all new/modified blobs going forward.</li></ul></li><li><strong>2. Deletions (Deletes are NOT replicated):</strong> If you delete a blob on the source, <strong>it is NOT deleted on the destination</strong>! Object Replication only replicates creations, updates, and metadata. This protects the destination against accidental deletions or ransomware, though it means the destination is not a strict 1:1 mirror for deletes.</li><li><strong>3. Blob Types &amp; Prefix Filters:</strong> Supports <strong>Block Blobs</strong> only (Page Blobs and Append Blobs are not supported). You can use <strong>Prefix Filters</strong> (e.g., <code>invoices/2026/</code>) to replicate only specific virtual folders.</li><li><strong>4. RPO &amp; Asynchronous Nature:</strong> Replication is <strong>asynchronous</strong> and driven by the <em>Blob Change Feed</em>. There is no strict real-time SLA (typically seconds to a few minutes depending on object size and queue load).</li></ul><h2>Job skills</h2><ul><li><strong>Task 1:</strong> Provision Storage Accounts (<code>StorageV2</code>) and containers using CAF naming conventions.</li><li><strong>Task 2:</strong> Enable <strong>Blob Versioning</strong> and <strong>Blob Change Feed</strong> (mandatory prerequisites).</li><li><strong>Task 3:</strong> Configure <strong>Object Replication</strong> within the same tenant (Same-Tenant) and validate status.</li><li><strong>Task 4:</strong> Configure <strong>Cross-Tenant Object Replication</strong> using a JSON policy file.</li></ul><h2>Comparison: Object Replication vs. AzCopy vs. Azure Data Factory vs. GRS</h2><table><thead><tr><th>Solution</th><th>How It Works</th><th>When to Use</th></tr></thead><tbody><tr><td><strong>Object Replication</strong></td><td>Native, event-driven asynchronous replication (Change Feed) at the container level.</td><td>Continuous synchronization of Block Blobs across accounts (Same-Tenant or Cross-Tenant) with prefix filters.</td></tr><tr><td><strong>AzCopy</strong></td><td>CLI utility for on-demand batch copying.</td><td>One-time migrations or simple scheduled scripts.</td></tr><tr><td><strong>Azure Data Factory (ADF)</strong></td><td>PaaS ETL/ELT and pipeline orchestration service.</td><td>When you need to <strong>transform</strong> data or integrate multiple sources (SQL, APIs, S3).</td></tr><tr><td><strong>GRS / RA-GRS</strong></td><td>Platform-managed geo-replication for the entire Storage Account.</td><td>Full-account Disaster Recovery (DR) against regional outages.</td></tr></tbody></table><h2>Task 1: Provision Storage Accounts and Containers</h2><ol><li>Sign in to the Azure portal (<code>https://portal.azure.com</code>) and create two <code>StorageV2</code> (<code>Standard_LRS</code>) Storage Accounts:</li></ol><table><thead><tr><th>Setting</th><th>Source</th><th>Destination</th></tr></thead><tbody><tr><td><strong>Resource Group</strong></td><td><code>rg-objrep-lab-brs-01</code></td><td><code>rg-objrep-lab-eus2-01</code></td></tr><tr><td><strong>Storage account name</strong></td><td><code>stobjrepsrcbrs01</code></td><td><code>stobjrepdsteus201</code></td></tr><tr><td><strong>Region</strong></td><td>Brazil South</td><td>East US 2</td></tr><tr><td><strong>Performance / Redundancy</strong></td><td>Standard / LRS</td><td>Standard / LRS</td></tr><tr><td><strong>Container</strong></td><td><code>source-data</code></td><td><code>destination-data</code></td></tr></tbody></table><p><em>Note:</em> Only <strong>Block Blobs</strong> are supported by Object Replication (Page Blobs and Append Blobs are not replicated).</p><h2>Task 2: Enable Blob Versioning and Blob Change Feed</h2><ol><li>On the source Storage Account (<code>stobjrepsrcbrs01</code>), go to <strong>Data management</strong> &gt; <strong>Data protection</strong>.</li><li>Check <strong>Enable versioning for blobs</strong> and <strong>Enable blob change feed</strong>, then select <strong>Save</strong>.</li><li>On the destination Storage Account (<code>stobjrepdsteus201</code>), go to <strong>Data management</strong> &gt; <strong>Data protection</strong>.</li><li>Check <strong>Enable versioning for blobs</strong>, then select <strong>Save</strong>.</li></ol><p><em>Did you know?</em> The <strong>Blob Change Feed</strong> on the source account provides the immutable change log that triggers asynchronous replication; without it, you cannot create replication rules.</p><h2>Task 3: Configure Object Replication (Same-Tenant)</h2><ol><li>On <code>stobjrepsrcbrs01</code>, go to <strong>Data management</strong> &gt; <strong>Object replication</strong> &gt; <strong>+ Create replication rules</strong>.</li><li>Under <strong>Destination storage account</strong>, select <code>stobjrepdsteus201</code>.</li><li>Under <strong>Container pair</strong>, map <code>source-data</code> &rarr; <code>destination-data</code> and select <strong>Save and create</strong>.</li><li>Upload a file to <code>source-data</code> and verify it appears automatically in <code>destination-data</code> (the source blob\'s <em>Replication status</em> changes from <code>Pending</code> to <code>Complete</code>).</li></ol><h2>Task 4: Configure Cross-Tenant Object Replication (JSON Policy)</h2><ol><li><strong>Enable Cross-Tenant:</strong> On both accounts (Source in Tenant A and Destination <code>stobjrepdstext01</code> in Tenant B), go to <strong>Settings</strong> &gt; <strong>Configuration</strong>, set <strong>Allow cross-tenant replication</strong> to <strong>Enabled</strong>, and select <strong>Save</strong>.</li><li><strong>Generate JSON on Destination (Tenant B):</strong> On <code>stobjrepdstext01</code> &gt; <strong>Object replication</strong> &gt; <strong>+ Create replication rules</strong>, enter the Source <em>Resource ID</em>, map the containers, and download the generated <code>policy.json</code>:</li></ol><pre><code>{\n  "policyId": "default",\n  "sourceAccount": "/subscriptions/&lt;SOURCE_SUB&gt;/resourceGroups/rg-objrep-lab-brs-01/providers/Microsoft.Storage/storageAccounts/stobjrepsrcbrs01",\n  "destinationAccount": "/subscriptions/&lt;DEST_SUB&gt;/resourceGroups/rg-objrep-lab-ext-01/providers/Microsoft.Storage/storageAccounts/stobjrepdstext01",\n  "rules": [\n    {\n      "ruleId": "00000000-0000-0000-0000-000000000000",\n      "sourceContainer": "source-data",\n      "destinationContainer": "destination-data",\n      "filters": { "prefixMatch": [] }\n    }\n  ]\n}</code></pre><ol start="3"><li><strong>Upload JSON on Source (Tenant A):</strong> On <code>stobjrepsrcbrs01</code> &gt; <strong>Object replication</strong>, select <strong>Upload replication rules</strong>, upload <code>policy.json</code>, and select <strong>Save</strong>.</li></ol><h2>Cleanup your resources</h2><p>To avoid ongoing charges after the lab, delete the lab Resource Groups:</p><pre><code>az group delete --name rg-objrep-lab-brs-01 --yes --no-wait\naz group delete --name rg-objrep-lab-eus2-01 --yes --no-wait</code></pre><h2>Learn more with self-paced training</h2><ul><li><a href="https://learn.microsoft.com/azure/storage/blobs/object-replication-overview" target="_blank" rel="noopener noreferrer">Object replication for block blobs (Microsoft Learn)</a></li><li><a href="https://learn.microsoft.com/azure/storage/blobs/object-replication-configure" target="_blank" rel="noopener noreferrer">Configure object replication (Microsoft Learn)</a></li><li><a href="https://learn.microsoft.com/azure/storage/blobs/object-replication-prevent" target="_blank" rel="noopener noreferrer">Prevent cross-tenant object replication (Microsoft Learn)</a></li></ul><h2>Key takeaways</h2><ul><li>Object Replication asynchronously copies <strong>Block Blobs</strong> at the container level with optional prefix filters.</li><li>Requires <strong>Blob Versioning</strong> on both accounts and <strong>Blob Change Feed</strong> on the source account.</li><li>Accounts created after Dec 2023 disable <strong>Cross-Tenant Replication</strong> by default (enable in <em>Configuration</em> and use <code>policy.json</code>).</li></ul>',
      category: 'Storage & Architecture',
      imageUrl: '/images/object-replication-architecture.png',
      date: '2026-12-06',
      readTime: '10 min read',
      author: 'Humberto Jezus',
      authorUid: 'admin-humberto',
      language: 'en',
      createdAt: '2026-12-06T12:10:00.000Z',
      updatedAt: '2026-12-06T12:10:00.000Z',
    },
  ],
  pages: {
    home: {
      id: 'home',
      title: 'Humberto Jezus',
      content: '<p>Arquiteto de Soluções Cloud. Compartilhando experiências reais, tutoriais práticos e a jornada no Microsoft Azure.</p>',
      isSystem: true,
      updatedAt: '2024-03-15T10:00:00.000Z',
    },
    about: {
      id: 'about',
      title: 'Sobre Mim',
      content: '<p>Este blog é dedicado a compartilhar conhecimento sobre Microsoft Azure, ajudando profissionais a navegarem no complexo mundo da computação em nuvem.</p>',
      isSystem: true,
      updatedAt: '2024-03-15T10:00:00.000Z',
    },
  },
};

let azureBlobClient: BlockBlobClient | null = null;
let storageMode: 'azure-blob-mi' | 'local-disk' = 'local-disk';
let dbReady = false;
let saveQueue: Promise<void> = Promise.resolve();

function getAzureBlobClient(): BlockBlobClient | null {
  if (!AZURE_STORAGE_ACCOUNT_URL) return null;
  if (!azureBlobClient) {
    // Zero-Trust: uses User-Assigned or System-Assigned Managed Identity (AZURE_CLIENT_ID) — no Storage Account Keys
    const credential = new DefaultAzureCredential();
    const serviceClient = new BlobServiceClient(AZURE_STORAGE_ACCOUNT_URL, credential);
    const containerClient = serviceClient.getContainerClient(AZURE_STORAGE_CONTAINER);
    azureBlobClient = containerClient.getBlockBlobClient(AZURE_STORAGE_BLOB_NAME);
  }
  return azureBlobClient;
}

function ensureLocalDb(): BlogDatabase {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
      return structuredClone(DEFAULT_DB);
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<BlogDatabase>;
    return {
      posts: Array.isArray(parsed.posts) ? parsed.posts : structuredClone(DEFAULT_DB.posts),
      pages: parsed.pages && typeof parsed.pages === 'object' ? parsed.pages : structuredClone(DEFAULT_DB.pages),
    };
  } catch (err) {
    console.error('Error loading local blog database, falling back to defaults:', err);
    return structuredClone(DEFAULT_DB);
  }
}

async function initDb(): Promise<BlogDatabase> {
  const blobClient = getAzureBlobClient();
  if (blobClient) {
    storageMode = 'azure-blob-mi';
    try {
      const exists = await blobClient.exists();
      if (!exists) {
        const seedJson = JSON.stringify(DEFAULT_DB, null, 2);
        await blobClient.upload(seedJson, Buffer.byteLength(seedJson, 'utf8'), {
          blobHTTPHeaders: { blobContentType: 'application/json; charset=utf-8' },
        });
        console.log(`Initialized Azure Blob Storage (${AZURE_STORAGE_CONTAINER}/${AZURE_STORAGE_BLOB_NAME}) via Managed Identity.`);
        dbReady = true;
        return structuredClone(DEFAULT_DB);
      }
      const download = await blobClient.downloadToBuffer();
      const parsed = JSON.parse(download.toString('utf8')) as Partial<BlogDatabase>;
      console.log(`Loaded blog database from Azure Blob Storage (${AZURE_STORAGE_CONTAINER}/${AZURE_STORAGE_BLOB_NAME}) via Managed Identity.`);
      dbReady = true;
      return {
        posts: Array.isArray(parsed.posts) ? parsed.posts : structuredClone(DEFAULT_DB.posts),
        pages: parsed.pages && typeof parsed.pages === 'object' ? parsed.pages : structuredClone(DEFAULT_DB.pages),
      };
    } catch (err) {
      console.error('Failed to initialize Azure Blob Storage via Managed Identity:', err);
      throw err;
    }
  }

  storageMode = 'local-disk';
  const loaded = ensureLocalDb();
  dbReady = true;
  return loaded;
}

function saveDb(db: BlogDatabase): void {
  const payload = JSON.stringify(db, null, 2);
  const blobClient = getAzureBlobClient();
  if (blobClient) {
    saveQueue = saveQueue
      .then(async () => {
        await blobClient.upload(payload, Buffer.byteLength(payload, 'utf8'), {
          blobHTTPHeaders: { blobContentType: 'application/json; charset=utf-8' },
        });
      })
      .catch((err) => {
        console.error('Error saving blog database to Azure Blob Storage:', err);
      });
    return;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, payload, 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let blogDb: BlogDatabase = structuredClone(DEFAULT_DB);

interface SessionPayload {
  uid: string;
  email: string;
  displayName: string;
  exp: number;
}

function signSession(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySession(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface AuthenticatedRequest extends Request {
  adminUser?: SessionPayload;
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Não autenticado.' });
  }
  const payload = verifySession(token);
  if (!payload) {
    return res.status(401).json({ error: 'Sessão expirada ou inválida.' });
  }
  req.adminUser = payload;
  return next();
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 15) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function startServer() {
  blogDb = await initDb();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Hardened HTTP Security Headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  // ==================== HEALTH PROBES (ACA Liveness / Readiness) ====================
  app.get('/healthz', (_req, res) => {
    return res.status(200).json({ status: 'ok' });
  });

  app.get('/readyz', (_req, res) => {
    if (!dbReady) {
      return res.status(503).json({ status: 'initializing' });
    }
    return res.status(200).json({ status: 'ready', storage: storageMode });
  });

  // ==================== AUTH ROUTES ====================
  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkLoginRateLimit(clientIp)) {
      return res.status(429).json({
        error: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.',
      });
    }

    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || normalizedEmail.length > 200 || password.length > 200) {
      return res.status(400).json({ error: 'Credenciais inválidas.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
    }

    if (normalizedEmail !== ADMIN_EMAIL) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    if (ADMIN_PASSWORD && !timingSafeStringEqual(password, ADMIN_PASSWORD)) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    loginAttempts.delete(clientIp);

    const payload: SessionPayload = {
      uid: 'admin-humberto',
      email: ADMIN_EMAIL,
      displayName: 'Humberto Jezus',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };

    const token = signSession(payload);
    return res.json({
      token,
      user: {
        uid: payload.uid,
        email: payload.email,
        displayName: payload.displayName,
        emailVerified: true,
      },
    });
  });

  app.get('/api/auth/session', requireAdmin, (req: AuthenticatedRequest, res) => {
    const payload = req.adminUser!;
    return res.json({
      user: {
        uid: payload.uid,
        email: payload.email,
        displayName: payload.displayName,
        emailVerified: true,
      },
    });
  });

  // ==================== POSTS API ====================
  app.get('/api/posts', (req, res) => {
    const lang = req.query.language;
    let list = [...blogDb.posts];
    if (lang === 'pt' || lang === 'en') {
      list = list.filter((p) => p.language === lang);
    }
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json(list);
  });

  app.get('/api/posts/:id', (req, res) => {
    const post = blogDb.posts.find((p) => p.id === req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Artigo não encontrado.' });
    }
    return res.json(post);
  });

  app.post('/api/posts', requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const excerpt = typeof body.excerpt === 'string' ? body.excerpt.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const readTime = typeof body.readTime === 'string' ? body.readTime.trim() : '';
    const author = typeof body.author === 'string' ? body.author.trim() : '';
    const authorPhotoUrl = typeof body.authorPhotoUrl === 'string' ? body.authorPhotoUrl.trim() : '';
    const language = body.language === 'en' ? 'en' : 'pt';

    if (!title || !excerpt || !content || !category || !imageUrl || !date || !readTime || !author) {
      return res.status(400).json({ error: 'Preencha todos os campos obrigatórios do artigo.' });
    }

    if (!/^https?:\/\//i.test(imageUrl) && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(imageUrl)) {
      return res.status(400).json({ error: 'Envie uma imagem válida ou informe uma URL http(s)://.' });
    }

    if (
      authorPhotoUrl &&
      !/^https?:\/\//i.test(authorPhotoUrl) &&
      !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(authorPhotoUrl)
    ) {
      return res.status(400).json({ error: 'A foto do autor deve ser uma imagem válida ou URL http(s)://.' });
    }

    const now = new Date().toISOString();
    const newPost: StoredPost = {
      id: crypto.randomUUID(),
      title: title.slice(0, 200),
      excerpt: excerpt.slice(0, 500),
      content: content.slice(0, 10000000),
      category: category.slice(0, 60),
      imageUrl: imageUrl.slice(0, 3000000),
      date: date.slice(0, 50),
      readTime: readTime.slice(0, 50),
      author: author.slice(0, 100),
      authorUid: req.adminUser!.uid,
      authorPhotoUrl: authorPhotoUrl ? authorPhotoUrl.slice(0, 1500000) : '',
      language,
      createdAt: now,
      updatedAt: now,
    };

    blogDb.posts.unshift(newPost);
    saveDb(blogDb);
    return res.status(201).json(newPost);
  });

  app.put('/api/posts/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = blogDb.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Artigo não encontrado.' });
    }

    const body = req.body ?? {};
    const existing = blogDb.posts[idx];

    const title = typeof body.title === 'string' ? body.title.trim() : existing.title;
    const excerpt = typeof body.excerpt === 'string' ? body.excerpt.trim() : existing.excerpt;
    const content = typeof body.content === 'string' ? body.content.trim() : existing.content;
    const category = typeof body.category === 'string' ? body.category.trim() : existing.category;
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : existing.imageUrl;
    const date = typeof body.date === 'string' ? body.date.trim() : existing.date;
    const readTime = typeof body.readTime === 'string' ? body.readTime.trim() : existing.readTime;
    const author = typeof body.author === 'string' ? body.author.trim() : existing.author;
    const authorPhotoUrl =
      typeof body.authorPhotoUrl === 'string' ? body.authorPhotoUrl.trim() : existing.authorPhotoUrl || '';
    const language = body.language === 'en' || body.language === 'pt' ? body.language : existing.language;

    if (!title || !excerpt || !content || !category || !imageUrl || !date || !readTime || !author) {
      return res.status(400).json({ error: 'Preencha todos os campos obrigatórios do artigo.' });
    }

    if (!/^https?:\/\//i.test(imageUrl) && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(imageUrl)) {
      return res.status(400).json({ error: 'Envie uma imagem válida ou informe uma URL http(s)://.' });
    }

    const updated: StoredPost = {
      ...existing,
      title: title.slice(0, 200),
      excerpt: excerpt.slice(0, 500),
      content: content.slice(0, 10000000),
      category: category.slice(0, 60),
      imageUrl: imageUrl.slice(0, 3000000),
      date: date.slice(0, 50),
      readTime: readTime.slice(0, 50),
      author: author.slice(0, 100),
      authorPhotoUrl: authorPhotoUrl.slice(0, 1500000),
      language,
      updatedAt: new Date().toISOString(),
    };

    blogDb.posts[idx] = updated;
    saveDb(blogDb);
    return res.json(updated);
  });

  app.delete('/api/posts/:id', requireAdmin, (req, res) => {
    const idx = blogDb.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Artigo não encontrado.' });
    }
    blogDb.posts.splice(idx, 1);
    saveDb(blogDb);
    return res.json({ deleted: true });
  });

  // ==================== PAGES API ====================
  app.get('/api/pages', (_req, res) => {
    const pages = Object.values(blogDb.pages).map((p) => ({
      ...p,
      isSystem: p.id === 'home' || p.id === 'about',
    }));
    return res.json(pages);
  });

  app.get('/api/pages/:id', (req, res) => {
    const page = blogDb.pages[req.params.id];
    if (!page) {
      return res.status(404).json({ error: 'Página não encontrada.' });
    }
    return res.json({
      ...page,
      isSystem: page.id === 'home' || page.id === 'about',
    });
  });

  app.post('/api/pages', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const rawId = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    const slug = rawId
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);

    if (!title) {
      return res.status(400).json({ error: 'O título da página é obrigatório.' });
    }
    if (!slug) {
      return res.status(400).json({ error: 'Informe um endereço (slug) válido para a página.' });
    }
    if (blogDb.pages[slug]) {
      return res.status(409).json({ error: 'Já existe uma página com este endereço (slug).' });
    }

    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 400) : '';
    const content = typeof body.content === 'string' ? body.content : '';
    const showInNav = Boolean(body.showInNav);
    const sections = Array.isArray(body.sections) ? body.sections.slice(0, 30) : [];

    const created: StoredPage = {
      id: slug,
      title: title.slice(0, 200),
      subtitle,
      content: content.slice(0, 10000000),
      showInNav,
      isSystem: false,
      sections,
      updatedAt: new Date().toISOString(),
    };

    blogDb.pages[slug] = created;
    saveDb(blogDb);
    return res.status(201).json(created);
  });

  app.put('/api/pages/:id', requireAdmin, (req, res) => {
    const pageId = req.params.id;
    if (!/^[a-z0-9_-]{1,50}$/i.test(pageId)) {
      return res.status(400).json({ error: 'ID de página inválido.' });
    }

    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const subtitle =
      typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 400) : undefined;
    const content = typeof body.content === 'string' ? body.content : '';

    if (!title) {
      return res.status(400).json({ error: 'O título da página é obrigatório.' });
    }

    const existing = blogDb.pages[pageId];
    const isSystem = pageId === 'home' || pageId === 'about';
    const showInNav = typeof body.showInNav === 'boolean' ? body.showInNav : existing?.showInNav ?? false;

    const homeConfig =
      pageId === 'home' && body.homeConfig && typeof body.homeConfig === 'object'
        ? body.homeConfig
        : existing?.homeConfig;

    const aboutConfig =
      pageId === 'about' && body.aboutConfig && typeof body.aboutConfig === 'object'
        ? body.aboutConfig
        : existing?.aboutConfig;

    const sections = Array.isArray(body.sections)
      ? body.sections.slice(0, 30)
      : existing?.sections;

    const updated: StoredPage = {
      id: pageId,
      title: title.slice(0, 200),
      subtitle: subtitle !== undefined ? subtitle : existing?.subtitle ?? '',
      content: content.slice(0, 10000000),
      showInNav: isSystem ? false : showInNav,
      isSystem,
      ...(homeConfig ? { homeConfig } : {}),
      ...(aboutConfig ? { aboutConfig } : {}),
      ...(sections ? { sections } : {}),
      updatedAt: new Date().toISOString(),
    };

    blogDb.pages[pageId] = updated;
    saveDb(blogDb);
    return res.json(updated);
  });

  app.delete('/api/pages/:id', requireAdmin, (req, res) => {
    const pageId = req.params.id;
    if (pageId === 'home' || pageId === 'about') {
      return res.status(400).json({ error: 'As páginas padrão (Início e Sobre Mim) não podem ser excluídas.' });
    }
    if (!blogDb.pages[pageId]) {
      return res.status(404).json({ error: 'Página não encontrada.' });
    }
    delete blogDb.pages[pageId];
    saveDb(blogDb);
    return res.json({ deleted: true });
  });

  // ==================== TRANSLATE API ====================
  async function translatePlainTextFree(text: string, targetLang: 'pt' | 'en'): Promise<string> {
    if (!text.trim()) return text;
    const tl = targetLang === 'pt' ? 'pt' : 'en';
    const sl = targetLang === 'pt' ? 'en' : 'pt';
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Free translator responded with ${response.status}`);
    }
    const data = (await response.json()) as any[];
    if (!Array.isArray(data?.[0])) return text;
    return data[0].map((segment: any) => (Array.isArray(segment) ? segment[0] : '')).join('');
  }

  async function translateHtmlPreservingStructure(html: string, targetLang: 'pt' | 'en'): Promise<string> {
    // Protect <pre>...</pre>, <code>...</code>, and all HTML tags while translating visible text nodes
    const tokens: { isTag: boolean; value: string }[] = [];
    const regex = /(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)/gi;
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      if (match.index > lastIdx) {
        tokens.push({ isTag: false, value: html.slice(lastIdx, match.index) });
      }
      tokens.push({ isTag: true, value: match[0] });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < html.length) {
      tokens.push({ isTag: false, value: html.slice(lastIdx) });
    }

    const translatedParts = await Promise.all(
      tokens.map(async (tok) => {
        if (tok.isTag || !tok.value.trim()) return tok.value;
        const leadingSpace = tok.value.match(/^\s*/)?.[0] || '';
        const trailingSpace = tok.value.match(/\s*$/)?.[0] || '';
        const core = tok.value.trim();
        try {
          const translated = await translatePlainTextFree(core, targetLang);
          return `${leadingSpace}${translated}${trailingSpace}`;
        } catch {
          return tok.value;
        }
      })
    );

    return translatedParts.join('');
  }

  async function translateWithAzure(
    fields: { title: string; excerpt: string; content: string; category: string; readTime: string; date: string },
    targetLang: 'pt' | 'en',
    key: string,
    region: string
  ) {
    const to = targetLang === 'pt' ? 'pt-br' : 'en';
    const endpoint = `https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&to=${to}&textType=html`;
    const headers: Record<string, string> = {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/json',
    };
    if (region) {
      headers['Ocp-Apim-Subscription-Region'] = region;
    }

    // Wrap <pre> blocks in notranslate so scripts stay untouched
    const safeContent = fields.content.replace(/<pre(\s|>)/gi, '<pre class="notranslate"$1');
    const body = [
      { Text: fields.title },
      { Text: fields.excerpt },
      { Text: safeContent },
      { Text: fields.category },
      { Text: fields.readTime },
      { Text: fields.date },
    ];

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`Azure Translator HTTP ${res.status}`);
    }
    const data = (await res.json()) as any[];
    const get = (i: number, fallback: string) => data?.[i]?.translations?.[0]?.text ?? fallback;
    return {
      title: get(0, fields.title),
      excerpt: get(1, fields.excerpt),
      content: get(2, fields.content).replace(/<pre class="notranslate"/gi, '<pre'),
      category: get(3, fields.category),
      readTime: get(4, fields.readTime),
      date: get(5, fields.date),
    };
  }

  app.post('/api/translate', async (req, res) => {
    try {
      const {
        title,
        excerpt,
        content,
        category,
        readTime,
        date,
        targetLanguage,
      } = req.body ?? {};

      if (targetLanguage !== 'pt' && targetLanguage !== 'en') {
        return res.status(400).json({ error: 'Invalid targetLanguage. Expected "pt" or "en".' });
      }

      if (typeof title !== 'string' || typeof content !== 'string' || !title.trim() || !content.trim()) {
        return res.status(400).json({ error: 'Article title and content are required.' });
      }

      if (title.length > 500 || content.length > 10000000) {
        return res.status(400).json({ error: 'Article payload exceeds maximum allowed size.' });
      }

      // Replace inline <img> tags (especially base64 uploads) with lightweight placeholders before translating
      const savedImages: string[] = [];
      const contentWithoutImgs = content.replace(/<img\b[^>]*>/gi, (tag) => {
        const idx = savedImages.length;
        savedImages.push(tag);
        return `[[IMG_PLACEHOLDER_${idx}]]`;
      });

      const restoreImages = (html: string) =>
        html.replace(/\[\[IMG_PLACEHOLDER_(\d+)\]\]/g, (_m, i) => savedImages[Number(i)] || '');

      const fields = {
        title,
        excerpt: typeof excerpt === 'string' ? excerpt : '',
        content: contentWithoutImgs,
        category: typeof category === 'string' ? category : '',
        readTime: typeof readTime === 'string' ? readTime : '',
        date: typeof date === 'string' ? date : '',
      };

      const azureTranslatorKey = cleanEnv(process.env.AZURE_TRANSLATOR_KEY);
      const azureTranslatorRegion = cleanEnv(process.env.AZURE_TRANSLATOR_REGION);

      // 1) Azure AI Translator (Free F0 tier = 2M chars/month on Azure)
      if (azureTranslatorKey) {
        try {
          const translated = await translateWithAzure(
            fields,
            targetLanguage,
            azureTranslatorKey,
            azureTranslatorRegion
          );
          return res.json({
            ...translated,
            content: restoreImages(translated.content),
          });
        } catch (azureErr) {
          console.warn('Azure Translator failed, trying fallback:', azureErr);
        }
      }

      // 2) Gemini API (when GEMINI_API_KEY is available)
      if (cleanEnv(process.env.GEMINI_API_KEY) && contentWithoutImgs.length <= 100000) {
        try {
          const ai = getAiClient();
          const targetLangLabel =
            targetLanguage === 'pt' ? 'Brazilian Portuguese (pt-BR)' : 'English (en-US)';

          const prompt = `Translate the following technical cloud/Azure blog article fields accurately and naturally into ${targetLangLabel}.
Rules:
- Preserve all HTML tags, attributes, links, [[IMG_PLACEHOLDER_N]] tokens, code blocks, and Markdown structure exactly as given.
- Do NOT translate code inside <pre> or <code> blocks.
- Keep technical product names (such as Microsoft Azure, Azure Bicep, Azure App Service, Azure Front Door, Azure Key Vault, DevOps, Terraform, FinOps, IAM) accurate and idiomatic for ${targetLangLabel}.
- Translate readTime naturally (e.g., "8 min read" <-> "8 min de leitura") and date naturally for ${targetLangLabel}.
- Return ONLY the JSON matching the requested schema.

Input JSON:
${JSON.stringify(fields)}`;

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  excerpt: { type: Type.STRING },
                  content: { type: Type.STRING },
                  category: { type: Type.STRING },
                  readTime: { type: Type.STRING },
                  date: { type: Type.STRING },
                },
                required: ['title', 'excerpt', 'content', 'category', 'readTime', 'date'],
              },
            },
          });

          const rawText = (response.text ?? '').trim();
          if (rawText) {
            const translated = JSON.parse(rawText);
            return res.json({
              ...translated,
              content: restoreImages(translated.content || ''),
            });
          }
        } catch (geminiErr) {
          console.warn('Gemini translation failed, falling back to zero-key translator:', geminiErr);
        }
      }

      // 3) Zero-key automatic translation fallback (works out-of-the-box on Azure without any API key)
      const [tTitle, tExcerpt, tContent, tCategory, tReadTime] = await Promise.all([
        translatePlainTextFree(fields.title, targetLanguage),
        translatePlainTextFree(fields.excerpt, targetLanguage),
        translateHtmlPreservingStructure(fields.content, targetLanguage),
        translatePlainTextFree(fields.category, targetLanguage),
        translatePlainTextFree(fields.readTime, targetLanguage),
      ]);

      return res.json({
        title: tTitle,
        excerpt: tExcerpt,
        content: restoreImages(tContent),
        category: tCategory,
        readTime: tReadTime,
        date: fields.date,
      });
    } catch (err: any) {
      console.error('Translation API error:', err);
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      return res.status(status).json({
        error: err?.message || 'Failed to translate article.',
      });
    }
  });

  // ==================== SEO ROUTES (robots.txt, sitemap.xml, og-image) ====================
  function getSiteBaseUrl(req: Request): string {
    const envUrl = cleanEnv(process.env.APP_URL);
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}`;
  }

  function escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeXml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeJsonLd(obj: Record<string, unknown>): string {
    return JSON.stringify(obj).replace(/</g, '\\u003c');
  }

  app.get('/api/posts/:id/og-image', (req, res) => {
    const post = blogDb.posts.find((p) => p.id === req.params.id);
    if (!post?.imageUrl) {
      return res.status(404).end();
    }
    const match = /^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/i.exec(post.imageUrl);
    if (!match) {
      if (/^https?:\/\//i.test(post.imageUrl)) {
        return res.redirect(302, post.imageUrl);
      }
      return res.status(404).end();
    }
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], 'base64');
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buf);
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getSiteBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /login',
        'Disallow: /api/',
        '',
        `Sitemap: ${baseUrl}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = getSiteBaseUrl(req);
    const urls: { loc: string; lastmod?: string; changefreq: string; priority: string }[] = [
      { loc: `${baseUrl}/`, changefreq: 'weekly', priority: '1.0' },
      { loc: `${baseUrl}/articles`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.8' },
    ];

    for (const post of blogDb.posts) {
      const lastmod = (post.updatedAt || post.createdAt || '').slice(0, 10);
      urls.push({
        loc: `${baseUrl}/post/${encodeURIComponent(post.id)}`,
        lastmod: /^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? lastmod : undefined,
        changefreq: 'monthly',
        priority: '0.8',
      });
    }

    for (const page of Object.values(blogDb.pages)) {
      if (page.id === 'home' || page.id === 'about') continue;
      const lastmod = (page.updatedAt || '').slice(0, 10);
      urls.push({
        loc: `${baseUrl}/p/${encodeURIComponent(page.id)}`,
        lastmod: /^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? lastmod : undefined,
        changefreq: 'monthly',
        priority: '0.7',
      });
    }

    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls
        .map(
          (u) =>
            `  <url>\n` +
            `    <loc>${escapeXml(u.loc)}</loc>\n` +
            (u.lastmod ? `    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n` : '') +
            `    <changefreq>${u.changefreq}</changefreq>\n` +
            `    <priority>${u.priority}</priority>\n` +
            `  </url>`
        )
        .join('\n') +
      '\n</urlset>\n';

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath =
      [path.resolve(process.cwd(), 'dist'), path.resolve(__dirname, '../dist'), path.resolve(__dirname, 'dist')].find(
        (p) => fs.existsSync(p)
      ) || path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    const baseIndexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf8') : '';

    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.includes(`${path.sep}badges${path.sep}`) || filePath.includes(`${path.sep}images${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      if (!baseIndexHtml) {
        return res.sendFile(indexHtmlPath);
      }

      const baseUrl = getSiteBaseUrl(req);
      const reqPath = req.path || '/';
      const canonical = `${baseUrl}${reqPath}`;

      let seoTitle = 'Humberto Jezus – Blog de Microsoft Azure & Cloud';
      let seoDesc =
        'Artigos práticos, arquiteturas reais, segurança, FinOps e automação em Microsoft Azure por Humberto Jezus, Enterprise Cloud Architect e MCT.';
      let ogType: 'website' | 'article' = 'website';
      let ogImage = '';
      let robots = 'index, follow';
      let extraJsonLd: Record<string, unknown> | null = null;

      if (reqPath.startsWith('/admin') || reqPath.startsWith('/login')) {
        robots = 'noindex, nofollow';
        seoTitle = 'Administração – Humberto Jezus';
      } else if (reqPath.startsWith('/post/')) {
        const postId = decodeURIComponent(reqPath.slice('/post/'.length).split('/')[0] || '');
        const post = blogDb.posts.find((p) => p.id === postId);
        if (post) {
          seoTitle = `${post.title} | Humberto Jezus`;
          seoDesc = (post.excerpt || seoDesc).slice(0, 160);
          ogType = 'article';
          ogImage = /^https?:\/\//i.test(post.imageUrl)
            ? post.imageUrl
            : post.imageUrl?.startsWith('data:image/')
              ? `${baseUrl}/api/posts/${encodeURIComponent(post.id)}/og-image`
              : '';
          extraJsonLd = {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: post.title,
            description: seoDesc,
            ...(ogImage ? { image: [ogImage] } : {}),
            datePublished: post.createdAt || post.date,
            dateModified: post.updatedAt || post.createdAt || post.date,
            articleSection: post.category,
            inLanguage: post.language === 'en' ? 'en-US' : 'pt-BR',
            mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
            author: { '@type': 'Person', name: post.author || 'Humberto Jezus' },
            publisher: { '@type': 'Person', name: 'Humberto Jezus' },
          };
        }
      } else if (reqPath.startsWith('/p/')) {
        const slug = decodeURIComponent(reqPath.slice('/p/'.length).split('/')[0] || '');
        const page = blogDb.pages[slug];
        if (page) {
          seoTitle = `${page.title} | Humberto Jezus`;
          seoDesc = (page.subtitle || seoDesc).slice(0, 160);
        }
      } else if (reqPath === '/articles') {
        seoTitle = 'Artigos de Microsoft Azure & Cloud | Humberto Jezus';
        seoDesc =
          'Explore tutoriais práticos, scripts PowerShell, Terraform, Azure Bicep, segurança IAM e FinOps no blog de Humberto Jezus.';
      } else if (reqPath === '/about') {
        seoTitle = 'Sobre Humberto Jezus | Enterprise Cloud Architect & MCT';
        seoDesc =
          'Conheça Humberto Jezus, Enterprise Cloud Architect e Microsoft Certified Trainer (MCT) especialista em migrações, IAM, governança e FinOps no Azure.';
      }

      const injectedTags = [
        `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
        `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
        ...(ogImage
          ? [
              `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
              `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
            ]
          : []),
        ...(extraJsonLd
          ? [`<script type="application/ld+json">${safeJsonLd(extraJsonLd)}</script>`]
          : []),
      ].join('\n    ');

      const html = baseIndexHtml
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seoTitle)}</title>`)
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="description" content="${escapeHtml(seoDesc)}" />`
        )
        .replace(
          /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="robots" content="${robots}" />`
        )
        .replace(
          /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:type" content="${ogType}" />`
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="${escapeHtml(seoTitle)}" />`
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:description" content="${escapeHtml(seoDesc)}" />`
        )
        .replace(
          /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:title" content="${escapeHtml(seoTitle)}" />`
        )
        .replace(
          /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:description" content="${escapeHtml(seoDesc)}" />`
        )
        .replace('</head>', `    ${injectedTags}\n  </head>`);

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
