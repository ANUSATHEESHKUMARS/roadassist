import axios from "axios";
import { Wrench, ShieldCheck, Eye, EyeOff, Sparkles, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useState } from "react";
import type { RegisterFormType } from "@/types/formType";
import type { RegisterRequest } from "@/types/auth";
import { register, googleLogin, getCurrentUser } from "@/services/authService";
import { useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import type { CredentialResponse } from "@react-oauth/google";
import { getApiErrorMessage } from "@/api/apiError";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/components/ui/toast/ToastProvider";
import { AuthPromotionalBackground } from "@/components/auth/AuthPromotionalBackground";
import { usePublicMedia } from "@/hooks/usePublicMedia";


export default function Register() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const setUser = useAuthStore((state) => state.setUser);
  const [showPassword, setShowpasword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");


  const { getSlotMedia, handleMediaLoadError } = usePublicMedia("register");
  const registerMedia = getSlotMedia("register-hero-background");

  const [error, setError] = useState({
    fullName: "",
    email: "",
    phoneNumber: "",
    password: "",
    confirmPassword: "",
    acceptedTerms: "",
  });

  const [formData, setFormData] = useState<RegisterFormType>({
    fullName: "",
    email: "",
    phoneNumber: "",
    password: "",
    confirmPassword: "",
    acceptedTerms: false,
  });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setApiError("");
    const newError = {
      fullName: "",
      email: "",
      phoneNumber: "",
      password: "",
      confirmPassword: "",
      acceptedTerms: "",
    };

    if (!formData.fullName.trim()) {
      newError.fullName = "Full name is required";
    }
    if (!formData.email.trim()) {
      newError.email = "Email is required";
    }
    if (!formData.phoneNumber.trim()) {
      newError.phoneNumber = "Phone number is required";
    }
    if (!formData.password) {
      newError.password = "password is required";
    }
    if (!formData.confirmPassword) {
      newError.confirmPassword = "Please confirm your password";
    } else if (formData.password !== formData.confirmPassword) {
      newError.confirmPassword = "Password do not match";
    }

    if (!formData.acceptedTerms) {
      newError.acceptedTerms = "You must accept the Terms & Conditions";
    }
    setError(newError);

    const hasError = Object.values(newError).some((error) => error !== "");

    if (hasError) {
      return;
    }

    const requestData: RegisterRequest = {
      fullName: formData.fullName.trim(),
      email: formData.email.trim(),
      phoneNumber: formData.phoneNumber.trim(),
      password: formData.password,
    };

    setIsSubmitting(true);
    try {
      await register(requestData);
      showToast("otp is sent to ur mail", "success")
      navigate("/verify-otp", { state: { email: requestData.email } });
    } catch (error: unknown) {
      const meesage = getApiErrorMessage(error);
      setApiError(meesage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleRegister = async (response: CredentialResponse) => {
    try {
      const idToken = response.credential;

      if (!idToken) {
        showToast("Google sign-in failed. Please try again.", "error");
        return;
      }

      await googleLogin(idToken);

      const userResponse = await getCurrentUser();
      const user = userResponse.data;

      // Validate the user's role information
      if (
        !user ||
        !Array.isArray(user.roles) ||
        user.roles.length === 0 ||
        !user.roles.includes(user.activeRole)
      ) {
        throw new Error("Invalid user role information");
      }

      // Store authenticated user
      setUser(user);

      showToast("Registration successful", "success");

      // Navigate based on the active role
      switch (user.activeRole) {
        case "superadmin":
          navigate("/superadmin/admins", { replace: true });
          break;

        case "admin":
          navigate("/admin/users", { replace: true });
          break;

        case "mechanic":
          navigate("/mechanic/dashboard", { replace: true });
          break;

        case "user":
          navigate("/user/dashboard", { replace: true });
          break;

        default:
          throw new Error("Unsupported user role");
      }
    } catch (error: unknown) {
      const errorCode = axios.isAxiosError(error)
        ? (error.response?.data as { code?: string } | undefined)?.code
        : undefined;

      if (errorCode === "ACCOUNT_BLOCKED") {
        showToast(
          "Your account has been blocked. Please contact support.",
          "error"
        );
      } else {
        showToast(
          "Google registration failed. Please try again.",
          "error"
        );
      }
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#060709] font-sans text-neutral-100 flex items-center justify-center p-4 sm:p-6 lg:p-12 overflow-x-hidden">
      {/* Cinematic Full-Page Automotive Background with Depth Gradients */}
      <AuthPromotionalBackground
        media={registerMedia}
        onMediaError={() => {
          void handleMediaLoadError("register-hero-background");
        }}
        overlayVariant="register"
      />

      {/* Main Centered Composition Container */}
      <div className="relative z-10 w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-12 lg:gap-16">

        {/* ================= LEFT SECTION: BRANDING & PLATFORM HIGHLIGHTS ================= */}
        <div className="w-full lg:w-5/12 flex flex-col justify-between py-4 lg:py-8 space-y-8">
          <div>
            {/* Logo & Platform Name */}
            <div className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-[#0d0e12]/80 border border-[#1a1c24] backdrop-blur-md mb-6 shadow-inner">
              <div className="h-6 w-6 rounded-md bg-[#ff3b30] flex items-center justify-center text-white shadow-sm shadow-[#ff3b30]/30">
                <Wrench className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                ROADASSIST <span className="text-[#ff3b30] font-normal">ENTERPRISE</span>
              </span>
            </div>

            {/* Impact Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Roadside assistance, <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-neutral-200 to-[#a1a1aa]">
                whenever you need it.
              </span>
            </h1>

            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#a1a1aa] max-w-lg">
              Connect with certified mechanics, track rapid emergency dispatch in real time, and get back on the road faster.
            </p>
          </div>

          {/* Enterprise Metric Cards */}
          <div className="grid grid-cols-2 gap-3.5 pt-2 max-w-md">
            <div className="rounded-xl bg-[#0d0e12]/75 border border-[#1a1c24] backdrop-blur-md p-4 flex flex-col justify-between shadow-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#a1a1aa]">Response</span>
                <Activity className="h-4 w-4 text-[#ff3b30]" />
              </div>
              <div className="text-xl font-bold text-white tracking-tight">&lt; 15 mins</div>
              <span className="text-[11px] text-neutral-400 mt-0.5">Average dispatch time</span>
            </div>

            <div className="rounded-xl bg-[#0d0e12]/75 border border-[#1a1c24] backdrop-blur-md p-4 flex flex-col justify-between shadow-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#a1a1aa]">Coverage</span>
                <ShieldCheck className="h-4 w-4 text-[#ff3b30]" />
              </div>
              <div className="text-xl font-bold text-white tracking-tight">100% Certified</div>
              <span className="text-[11px] text-neutral-400 mt-0.5">Verified rescue fleet</span>
            </div>
          </div>

          {/* Trust Badge */}
          <div className="flex items-center gap-3 pt-2 text-xs text-[#a1a1aa]">
            <Sparkles className="h-4 w-4 text-[#ff3b30]" />
            <span>24/7 nationwide telematics & rapid fleet dispatch</span>
          </div>
        </div>

        {/* ================= RIGHT SECTION: REGISTRATION GLASS CARD ================= */}
        <div className="w-full lg:w-7/12 max-w-xl">
          <div className="relative rounded-2xl bg-[#0d0e12]/90 border border-[#1a1c24] backdrop-blur-xl shadow-2xl p-6 sm:p-9">

            {/* Card Header */}
            <div className="mb-6">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Create Your User Account
              </h2>
              <p className="text-xs sm:text-sm text-[#a1a1aa] mt-1">
                Sign up for a RoadAssist User account to book roadside services and track emergency requests.
              </p>
            </div>

            {/* Registration Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* API Feedback Alert */}
              {apiError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3">
                  <p className="text-xs text-red-400 font-medium">
                    {apiError}
                  </p>
                </div>
              )}

              {/* Full Name */}
              <div className="space-y-1.5">
                <Label htmlFor="fullName" className="text-xs font-medium text-neutral-300">
                  Full Name
                </Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="John Doe"
                  value={formData.fullName}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      fullName: e.target.value,
                    })
                  }
                  className="h-10 bg-[#060709]/80 border-[#1a1c24] text-xs text-neutral-200 placeholder:text-neutral-600 focus-visible:ring-1 focus-visible:ring-[#ff3b30] focus-visible:border-[#ff3b30]"
                />
                {error.fullName && (
                  <p className="text-xs text-red-500">{error.fullName}</p>
                )}
              </div>

              {/* Email Address */}
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-medium text-neutral-300">
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="name@company.com"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      email: e.target.value,
                    });
                  }}
                  className="h-10 bg-[#060709]/80 border-[#1a1c24] text-xs text-neutral-200 placeholder:text-neutral-600 focus-visible:ring-1 focus-visible:ring-[#ff3b30] focus-visible:border-[#ff3b30]"
                />
                {error.email && (
                  <p className="text-xs text-red-500">{error.email}</p>
                )}
              </div>

              {/* Mobile Number */}
              <div className="space-y-1.5">
                <Label htmlFor="mobile" className="text-xs font-medium text-neutral-300">
                  Mobile Number
                </Label>
                <Input
                  id="mobile"
                  type="tel"
                  placeholder="Enter 10-digit mobile number"
                  value={formData.phoneNumber}
                  maxLength={10}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      phoneNumber: e.target.value,
                    })
                  }
                  className="h-10 bg-[#060709]/80 border-[#1a1c24] text-xs text-neutral-200 placeholder:text-neutral-600 focus-visible:ring-1 focus-visible:ring-[#ff3b30] focus-visible:border-[#ff3b30]"
                />
                {error.phoneNumber && (
                  <p className="text-xs text-red-500">{error.phoneNumber}</p>
                )}
              </div>

              {/* Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-xs font-medium text-neutral-300">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          password: e.target.value,
                        })
                      }
                      className="h-10 bg-[#060709]/80 border-[#1a1c24] text-xs text-neutral-200 pr-9 focus-visible:ring-1 focus-visible:ring-[#ff3b30] focus-visible:border-[#ff3b30]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowpasword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm text-neutral-400 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {error.password && (
                    <p className="text-xs text-red-500">{error.password}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword" className="text-xs font-medium text-neutral-300">
                    Confirm Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      value={formData.confirmPassword}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          confirmPassword: e.target.value,
                        })
                      }
                      className="h-10 bg-[#060709]/80 border-[#1a1c24] text-xs text-neutral-200 pr-9 focus-visible:ring-1 focus-visible:ring-[#ff3b30] focus-visible:border-[#ff3b30]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "Hide confirm password"
                          : "Show confirm password"
                      }
                      aria-pressed={showConfirmPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm text-neutral-400 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {error.confirmPassword && (
                    <p className="text-xs text-red-500">{error.confirmPassword}</p>
                  )}
                </div>
              </div>

              {/* Terms & Conditions Checkbox */}
              <div className="flex items-start gap-3 pt-1.5">
                <Checkbox
                  id="terms"
                  checked={formData.acceptedTerms}
                  onCheckedChange={(checked) =>
                    setFormData({
                      ...formData,
                      acceptedTerms: checked === true,
                    })
                  }
                  aria-invalid={Boolean(error.acceptedTerms)}
                  className="mt-0.5 size-5 cursor-pointer rounded-[5px] border-2 border-muted-foreground/70 bg-background hover:border-foreground data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 [&_[data-slot=checkbox-indicator]>svg]:size-4"
                />
                <div className="flex flex-col">
                  <Label
                    htmlFor="terms"
                    className="block text-[13px] leading-relaxed font-normal text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                  >
                    I accept the{" "}
                    <span className="text-primary font-medium hover:underline">
                      Terms & Conditions
                    </span>{" "}
                    and Privacy Policy.
                  </Label>
                  {error.acceptedTerms && (
                    <p className="text-xs text-red-500 mt-1">{error.acceptedTerms}</p>
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-10 bg-[#ff3b30] hover:bg-[#e62c25] active:scale-[0.99] text-white font-semibold text-xs tracking-wide rounded-lg shadow-lg shadow-[#ff3b30]/20 transition-all mt-3 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? "Creating Account..." : "Register"}
              </Button>

              {/* Divider */}
              <div className="relative my-4 flex items-center justify-center">
                <div className="w-full border-t border-[#1a1c24]" />
                <span className="absolute bg-[#0d0e12] px-3 text-[10px] uppercase tracking-wider text-neutral-500 font-medium">
                  OR
                </span>
              </div>

              {/* Google Login Component Container */}
              <div className="w-full flex justify-center py-0.5">
                <GoogleLogin
                  theme="filled_black"
                  shape="rectangular"
                  width="100%"
                  onSuccess={handleGoogleRegister}
                  onError={() => {
                    console.log("Google Login Failed");
                  }}
                />
              </div>

              {/* Login Navigation Link */}
              <p className="text-center text-xs text-[#a1a1aa] pt-2">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="text-[#ff3b30] font-semibold hover:underline cursor-pointer ml-1 focus:outline-none"
                >
                  Login
                </button>
              </p>
            </form>
          </div>
        </div>

      </div>
    </div>
  );
}