/**
 * @scalemule/nextjs
 *
 * Official ScaleMule SDK for Next.js applications.
 *
 * Provides authentication, storage, and user management hooks
 * for seamless integration with ScaleMule backend services.
 *
 * @example
 * ```tsx
 * // app/layout.tsx
 * import { ScaleMuleProvider } from '@scalemule/nextjs'
 *
 * export default function RootLayout({ children }) {
 *   return (
 *     <ScaleMuleProvider
 *       apiKey={process.env.NEXT_PUBLIC_SCALEMULE_API_KEY!}
 *       gatewayUrl="https://api.scalemule.com"
 *     >
 *       {children}
 *     </ScaleMuleProvider>
 *   )
 * }
 *
 * // app/login/page.tsx
 * import { useAuth } from '@scalemule/nextjs'
 *
 * export default function LoginPage() {
 *   const { login, error } = useAuth()
 *
 *   const handleLogin = async (email, password) => {
 *     await login({ email, password })
 *   }
 * }
 * ```
 */

// Provider
export {
  ScaleMuleProvider,
  useScaleMule,
  useScaleMuleClient,
  useMoneyClient,
} from './provider'
export type { ScaleMuleProviderProps } from './provider'

// Hooks
export { useAuth } from './hooks/useAuth'
export { connectLedveryAccount, ledverySignInUrl, startLedverySignIn } from './hooks/useAuth'
export type { LedveryLinkInput, LedveryLinkOutcome, LedverySignInStartOptions } from './hooks/useAuth'
export { useBilling } from './hooks/useBilling'
export { useContent } from './hooks/useContent'
export { useAudio } from './hooks/useAudio'
export type {
  AudioFile,
  AudioUploadResult,
  UseAudioReturn,
  UseAudioUploadOptions,
} from './hooks/useAudio'
export { useTtsJob } from './hooks/useTtsJob'
export type { UseTtsJobOptions, UseTtsJobReturn } from './hooks/useTtsJob'

// Media
// `NarrationPlayer` was a public export through 0.1.24, removed in 0.1.27,
// and restored here as a backward-compat surface. Removal of a documented
// component in a patch-line bump was a regression; this brings it back
// with the same prop API so consumers (Gistyo) keep building.
export { NarrationPlayer } from './components/narration-player'
export type { NarrationPlayerProps, NarrationPlayerAudio } from './components/narration-player'
export { useMedia } from './hooks/useMedia'
export type { MediaUploadResult, UseMediaUploadOptions, UseMediaReturn, MediaPolicy } from './hooks/useMedia'
export { useFileStatus } from './hooks/useFileStatus'
export type {
  ConversationKind,
  UseFileStatusOptions,
  UseFileStatusReturn,
} from './hooks/useFileStatus'
export { ScaleMuleMedia } from './components/ScaleMuleMedia'
export type { ScaleMuleMediaProps } from './components/ScaleMuleMedia'
export { useMoney } from './hooks/useMoney'
export { useUser } from './hooks/useUser'
export { useRealtime } from './hooks/useRealtime'
export { useAnalytics } from './hooks/useAnalytics'
export { useFeatureFlags } from './hooks/useFeatureFlags'
export { useExperiment } from './hooks/useExperiment'
export type { UseExperimentOptions, UseExperimentReturn } from './hooks/useExperiment'
export { usePushNotifications } from './hooks/usePushNotifications'
export { useShare } from './hooks/useShare'
export { useFeedback } from './hooks/useFeedback'
export type { UseFeedbackOptions, UseFeedbackResult } from './hooks/useFeedback'
export { useVote } from './hooks/useVote'
export type { UseVoteOptions, UseVoteReturn, VoteState } from './hooks/useVote'

// Components
export { FeedbackWidget } from './components/FeedbackWidget'
export type { FeedbackWidgetProps } from './components/FeedbackWidget'
export { VoteButton } from './components/VoteButton'
export type { VoteButtonProps, VoteButtonClassNames } from './components/VoteButton'
export { LedverySignInCard, LedveryArrival, ledveryCardCss } from './components/LedverySignInCard'
export type { LedveryInCardSignIn, LedverySignInCardProps } from './components/LedverySignInCard'
export { LEDVERY_SIGN_IN_METHODS } from './ledvery-methods'
export type { LedverySignInMethod } from './ledvery-methods'
export { RegisterHoneypot, useHoneypot } from './components/RegisterHoneypot'
export type {
  RegisterHoneypotProps,
  UseHoneypotReturn,
  HoneypotFieldName,
} from './components/RegisterHoneypot'
export type {
  FeedbackItem,
  FeedbackItemInput,
  FeedbackPriority,
  FeedbackStatus,
  FeedbackType,
  FeedbackWidgetConfig,
} from './types/feedback'
export type {
  RealtimeEvent,
  RealtimeMessage,
  RealtimeStatus,
  UseRealtimeOptions,
  UseRealtimeReturn,
} from './hooks/useRealtime'
export type {
  FeatureFlagEvaluation,
  FeatureFlagEvaluation as FeatureFlagResult,
  UseFeatureFlagsOptions,
  UseFeatureFlagsOptions as UseFlagsOptions,
  UseFeatureFlagsReturn,
  UseFeatureFlagsReturn as UseFlagsReturn,
} from './hooks/useFeatureFlags'
export type {
  UsePushNotificationsOptions,
  UsePushNotificationsReturn,
} from './hooks/usePushNotifications'
export type {
  UseShareOptions,
  UseShareReturn,
} from './hooks/useShare'

// Error class
export { ScaleMuleApiError } from './types'

// Types
export type {
  // Config
  ScaleMuleConfig,
  ScaleMuleEnvironment,
  StorageAdapter,

  // API Response
  ApiResponse,
  ApiError,

  // User
  User,
  Profile,

  // Auth
  RegisterRequest,
  LoginRequest,
  LoginResponse,
  CookieLoginResponse,
  ProxyBearerLoginResponse,
  AuthLoginResponse,
  CookieOAuthCallbackResponse,
  LoginResponseWithMFA,
  DeviceFingerprint,
  LoginDeviceInfo,
  LoginRiskInfo,
  RefreshResponse,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
  ChangePasswordRequest,
  ChangeEmailRequest,
  Session,

  // OAuth
  OAuthProvider,
  OAuthConfig,
  OAuthStartResponse,
  OAuthCallbackRequest,
  OAuthCallbackResponse,
  LinkedAccount,

  // MFA
  MFAMethod,
  MFASetupRequest,
  MFATOTPSetupResponse,
  MFASMSSetupResponse,
  MFAVerifyRequest,
  MFAChallengeResponse,
  MFAStatus,

  // Phone Auth
  PhoneSendCodeRequest,
  PhoneVerifyRequest,
  PhoneLoginRequest,

  // Storage
  StorageFile,
  UploadOptions,
  ListFilesParams,
  ListFilesResponse,
  UploadResponse,
  SignedUploadUrl,
  SignedUploadRequest,
  SignedUploadResponse,
  SignedUploadCompleteRequest,

  // Client Context (for server-to-server forwarding)
  ClientContext,

  // Profile
  UpdateProfileRequest,

  // Hook returns
  UseAuthReturn,
  UseBillingReturn,
  UseContentReturn,
  UseUserReturn,
  UseAnalyticsReturn,
  UseAnalyticsOptions,

  // Account switcher
  KnownAccountInfo,

  // Billing / Marketplace
  ConnectedAccount,
  AccountBalance,
  BillingPayment,
  BillingRefund,
  BillingPayout,
  PayoutSchedule,
  BillingTransaction,
  TransactionSummary,

  // Analytics
  AnalyticsEvent,
  PageViewData,
  UTMParams,
  DeviceInfo,
  EnhancedAnalyticsEvent,
  TrackEventResponse,
  BatchTrackRequest,
} from './types'

// Client (for advanced usage)
export { ScaleMuleClient, createClient } from './client'
export type { ClientConfig, RequestOptions } from './client'

// Money client re-exports
export { createMoneyClient, MoneyClient } from '@scalemule/money'
export type { MoneyClientConfig } from '@scalemule/money'

// Validation helpers
export {
  validators,
  validateForm,
  sanitizeForLog,
  createSafeLogger,
  phoneCountries,
  normalizePhone,
  composePhone,
} from './validation'
export type {
  PasswordValidationResult,
  PhoneValidationResult,
  UsernameValidationResult,
  PhoneCountry,
} from './validation'

export type { SecurityChallenge, SecurityChallengePrompt } from './security-challenge'

export { captureLedveryArrival, forgetLedveryPreferences, ledveryArrival } from './ledvery-preferences'
export { LedveryAppCard, type LedveryAppCardProps } from './components/LedveryAppCard'
export { LedveryLinkCard } from './components/LedveryLinkCard'
