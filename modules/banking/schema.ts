import { bnkAccounts, bnkBanks, bnkTransactionTypes } from './schema/catalogs.js'
import { bnkDocumentLines, bnkDocuments, bnkReconciliationItems, bnkReconciliations } from './schema/documents.js'

export * from './schema/catalogs.js'
export * from './schema/documents.js'

export default {
  bnkBanks, bnkAccounts, bnkTransactionTypes, bnkDocuments, bnkDocumentLines, bnkReconciliations, bnkReconciliationItems,
}
