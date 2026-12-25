export type UserId = string
export type PageId = 'dashboard' | 'movements' | 'scheduled' | 'reimbursements' | 'accounts' | 'budgets' | 'categories' | 'beneficiaries' | 'tags' | 'search-reports' | 'contacts' | 'guide' | 'account'
export type MovementType = 'expense' | 'income'
export type Scope = 'family' | 'personal'
export type BankingOperationType = 'bank_transfer' | 'postal_order' | 'cbill' | 'f24' | 'pagopa'

export interface User {
  id: UserId
  name: string
  firstName?: string
  lastName?: string
  email: string
  initials: string
}

export interface FamilyMembershipSnapshot {
  familyMemberIds?: UserId[]
  familyMemberNames?: Record<UserId, string>
}

export interface Account {
  id: string
  ownerId?: UserId
  name: string
  institution: string
  type: 'bank' | 'credit' | 'cash' | 'paypal' | 'welfare'
  scope: Scope
  openingBalance: number
  openingBalanceDate?: string
  monthlySpendingLimit?: number
}

export interface Category {
  id: string
  name: string
  scope: Scope
  ownerId?: UserId
  movementType: MovementType
  color: string
  monthlyBudget?: number
  budgetCarryovers?: Record<string, number>
}

export interface Beneficiary {
  id: string
  name: string
  scope: Scope
  ownerId?: UserId
}

export interface Sender {
  id: string
  name: string
  scope: Scope
  ownerId?: UserId
}

export interface Tag {
  id: string
  name: string
  scope: Scope
  ownerId?: UserId
  color: string
}

export interface MovementSplit {
  id: string
  amount: number
  categoryId: string
  description?: string
  comments?: string
  beneficiaryId?: string
  tagId?: string
  tagIds?: string[]
  shared: boolean
  commissionedPurchaseId?: string
  excludeFromReports?: boolean
}

export interface Movement extends FamilyMembershipSnapshot {
  id: string
  type: MovementType
  authorId: UserId
  memberId: UserId
  amount: number
  date: string
  description: string
  categoryId: string
  beneficiaryId?: string
  senderId?: string
  accountId: string
  welfareAccountId?: string
  welfareAmount?: number
  welfarePrimary?: boolean
  bankFeeAmount?: number
  bankFeeCategoryId?: string
  bankingOperationType?: BankingOperationType
  tagId?: string
  tagIds?: string[]
  comments?: string
  shared: boolean
  splits?: MovementSplit[]
  installmentPlanId?: string
  installmentProvider?: string
  installmentNumber?: number
  installmentCount?: number
  sharedSettlementAmount?: number
  affectsAccountBalance?: boolean
  commissionedPurchaseId?: string
  paidByUserId?: UserId
  excludeFromReports?: boolean
  createdAt: string
}

export interface ScheduledPayment extends FamilyMembershipSnapshot {
  id: string
  planId: string
  authorId: UserId
  memberId: UserId
  amount: number
  dueDate: string
  description: string
  categoryId: string
  beneficiaryId?: string
  accountId: string
  accountOverridden?: boolean
  tagId?: string
  tagIds?: string[]
  comments?: string
  shared: boolean
  splits?: MovementSplit[]
  provider?: string
  installmentNumber: number
  installmentCount: number
  status: 'scheduled' | 'paid'
  paidMovementId?: string
  affectsAccountBalance?: boolean
  commissionedPurchaseId?: string
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly'

export interface RecurringMovement extends FamilyMembershipSnapshot {
  id: string
  authorId: UserId
  memberId: UserId
  type: MovementType
  amount: number
  amountMode: 'fixed' | 'variable'
  nextDate: string
  frequency: RecurringFrequency
  anchorDay?: number
  description: string
  categoryId: string
  beneficiaryId?: string
  senderId?: string
  accountId: string
  tagId?: string
  tagIds?: string[]
  comments?: string
  shared: boolean
  status: 'active' | 'paused'
  createdAt: string
}

export interface Transfer extends FamilyMembershipSnapshot {
  id: string
  authorId: UserId
  fromAccountId: string
  toAccountId: string
  amount: number
  feeAmount?: number
  feeCategoryId?: string
  date: string
  description: string
}

export interface Reimbursement extends FamilyMembershipSnapshot {
  id: string
  groupId?: string
  fromId: UserId
  toId: UserId
  amount: number
  date: string
  authorId: UserId
  fromAccountId?: string
  toAccountId?: string
  status?: 'pending' | 'confirmed' | 'rejected' | 'cancelled'
  confirmedBy?: UserId
  confirmedAt?: string
  rejectedBy?: UserId
  rejectedAt?: string
  settlementMethod?: 'money' | 'purchase'
  workDescription?: string
  commissionedPurchaseId?: string
  changeRequest?: ReimbursementChangeRequest
  cancelledBy?: UserId
  cancelledAt?: string
}

export interface ReimbursementChangeRequest {
  id: string
  kind: 'update' | 'delete'
  requestedBy: UserId
  requestedAt: string
  amount?: number
  date?: string
  selectedAccountId?: string
}

export type LoanStatus = 'pending' | 'confirmed' | 'rejected'
export type LoanRepaymentMethod = 'money' | 'purchase' | 'family_credit'

export interface Loan extends FamilyMembershipSnapshot {
  id: string
  lenderId: UserId
  borrowerId: UserId
  amount: number
  date: string
  description: string
  authorId: UserId
  lenderAccountId: string
  borrowerAccountId?: string
  status: LoanStatus
  confirmedBy?: UserId
  confirmedAt?: string
  rejectedBy?: UserId
  rejectedAt?: string
}

export interface LoanRepayment extends FamilyMembershipSnapshot {
  id: string
  loanId: string
  lenderId: UserId
  borrowerId: UserId
  amount: number
  date: string
  description: string
  authorId: UserId
  method: LoanRepaymentMethod
  fromAccountId?: string
  toAccountId?: string
  categoryId?: string
  payerMovementId?: string
  recipientMovementId?: string
  status: LoanStatus
  confirmedBy?: UserId
  confirmedAt?: string
  rejectedBy?: UserId
  rejectedAt?: string
}

export interface Contact {
  id: UserId
  name: string
  email: string
  initials: string
  source: 'friend' | 'family'
  familyNames?: string[]
}

export interface ContactInvitation {
  id: string
  email: string
  status: 'pending' | 'expired' | 'declined'
  createdAt: string
  expiresAt: string
}

export interface CommissionedPurchase {
  id: string
  payerId: UserId
  recipientId?: UserId
  invitationId?: string
  familyId?: string
  reimbursementId?: string
  payerMovementId: string
  amount: number
  purchaseDate: string
  description: string
  status: 'pending' | 'confirmed' | 'rejected'
  recipientMovementId?: string
  recipientCategoryId?: string
  recipientAccountId?: string
  createdAt: string
  resolvedAt?: string
  reimbursementStatus?: 'not_issued' | 'pending' | 'confirmed' | 'cancelled'
  reimbursementSourceAccountId?: string
  reimbursementDestinationAccountId?: string
  reimbursementIssuedAt?: string
  reimbursementConfirmedAt?: string
  reimbursementCancelledAt?: string
}

export interface ReimbursementAccountReference {
  familyId: string
  ownerId: UserId
  accountId: string
  name: string
}

export interface SearchReportFilters {
  query: string
  dateFrom: string
  dateTo: string
  movementType: MovementType | 'all'
  counterpartyType?: 'beneficiary' | 'sender'
  counterpartyId?: string
  categoryId?: string
  tagId?: string
}

export interface SearchReport {
  id: string
  ownerId: UserId
  name: string
  filters: SearchReportFilters
  excludedMovementIds?: string[]
  createdAt: string
  updatedAt: string
}

export interface AppData {
  version: 3
  settlementVisibility?: Record<UserId, Record<string, 'archived' | 'removed'>>
  mobileNavigation?: Record<UserId, PageId[]>
  defaultMovementAccountIds?: Record<string, string>
  accounts: Account[]
  archivedFamilyAccountIds?: string[]
  categories: Category[]
  deletedCategoryIds?: string[]
  beneficiaries: Beneficiary[]
  senders: Sender[]
  deletedBeneficiaryIds?: string[]
  deletedSenderIds?: string[]
  tags: Tag[]
  deletedTagIds?: string[]
  tagReportIds: string[]
  searchReports: SearchReport[]
  movements: Movement[]
  scheduledPayments: ScheduledPayment[]
  recurringMovements: RecurringMovement[]
  transfers: Transfer[]
  reimbursements: Reimbursement[]
  loans: Loan[]
  loanRepayments: LoanRepayment[]
}
