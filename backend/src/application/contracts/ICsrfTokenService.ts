export type CsrfTokenScope = "preauth" | "auth";

export type CsrfBindingInput =
    | {
          scope: "preauth";
          preAuthId: string;
      }
    | {
          scope: "auth";
          userId: string;
          sessionId: string;
      };

export interface IssuedCsrfToken {
    token: string;
    expiresInSeconds: number;
    expiresAt: Date;
    scope: CsrfTokenScope;
}

export type CsrfValidationFailureCode =
    | "CSRF_TOKEN_MISSING"
    | "CSRF_TOKEN_INVALID"
    | "CSRF_TOKEN_EXPIRED"
    | "CSRF_SESSION_MISMATCH";

export type VerifyCsrfTokenResult =
    | {
          valid: true;
          scope: CsrfTokenScope;
          expiresAt: Date;
      }
    | {
          valid: false;
          code: CsrfValidationFailureCode;
          message: string;
      };

export interface ICsrfTokenService {
    issueToken(binding: CsrfBindingInput): IssuedCsrfToken;

    verifyToken(
        rawToken: string,
        expectedBinding: CsrfBindingInput
    ): VerifyCsrfTokenResult;

    generatePreAuthId(): string;
}

