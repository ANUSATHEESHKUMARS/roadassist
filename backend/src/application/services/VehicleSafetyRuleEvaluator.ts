import type { EmergencyIssueCategory } from "../../domain/User/entities/EmergencyRequest.js";
import type { MechanicCategory } from "../../domain/User/entities/MechanicCategory.js";
import type {
    AssistantSafetyAlertDTO,
    AssistantUrgency,
    ConversationMessageDTO,
    ServiceRecommendationDTO,
    VehicleAnalysisResult,
} from "../dtos/ai/VehicleAssistantDto.ts";

interface SafetySignalRule {
    id: string;
    label: string;
    urgency: AssistantUrgency;
    callPublicEmergency: boolean;
    emergencyIssueCategory: EmergencyIssueCategory;
    patterns: readonly RegExp[];
    negatedPatterns: readonly RegExp[];
    safetyAdvice: string[];
    malayalamAdvice: string;
    possibleCause: string;
}

const CLAUSE_SPLIT_REGEX = /[\n,;.?]+|\b(?:but|however|although|yet|though|pakshe)\b|പക്ഷേ/i;

const HYPOTHETICAL_CLAUSE_REGEX =
    /\b(?:what\s+if|suppose|hypothetically|in\s+theory|in\s+general|generally\s+speaking|someday|one\s+day)\b/i;

const ACTIVE_SYMPTOM_ANCHOR_REGEX =
    /\b(?:my|our|happening|started|just\s+now|right\s+now|currently|while\s+driving|smell|seeing|see|coming|leaking|failed|locked|burst)\b|[\u0d00-\u0d7f]/i;

const NEGATION_PREFIX_EN =
    "(?:no|not|without|never|isn't|is\\s+not|are\\s+not|wasn't|haven't|hasn't|doesn't|didn't|zero)\\s+(?:any\\s+|a\\s+)?";
const NEGATION_SUFFIX_ML_MANGLISH = "(?:ഇല്ല|കുഴപ്പമില്ല|കാണുന്നില്ല|അല്ല|illa|kuzhappamilla)";

const CONTRADICTORY_ADVICE_REGEX =
    /(?:^|[^a-z])(?:keep\s+driving|continue\s+driving|safe\s+to\s+drive|okay\s+to\s+drive|drive\s+(?:slowly\s+)?to\s+(?:a\s+)?(?:workshop|garage|service|home)|you\s+can\s+drive|open\s+the\s+radiator\s+cap)/i;

const SAFE_NEGATION_OF_DRIVING_REGEX =
    /(?:do\s+not|don't|never|avoid)\s+(?:continue\s+driving|keep\s+driving|drive|open\s+the\s+radiator)/i;

const SAFETY_RULES: readonly SafetySignalRule[] = [
    {
        id: "fire_or_sparks",
        label: "fire_or_sparks",
        urgency: "critical",
        callPublicEmergency: true,
        emergencyIssueCategory: "accident",
        patterns: [
            /\b(?:fire|flames|on\s+fire|catching\s+fire|caught\s+fire|sparks|sparking)\b/i,
            /\b(?:thee|theepidutham|katthunnu|spark\s+varunnu)\b/i,
            /(?:തീ|തീപിടുത്തം|കത്തുന്നു|സ്പാർക്ക്)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:fire|flames|sparks|sparking)`, "i"),
            new RegExp(`(?:തീ|തീപിടുത്തം|സ്പാർക്ക്|thee)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Pull over away from traffic immediately, shut off the ignition, evacuate everyone from the vehicle, and keep a safe distance.",
            "Do NOT open the hood/bonnet if you see flames, as fresh oxygen can accelerate a fire.",
            "Call public emergency / fire services immediately if active fire or injury is present; RoadAssist roadside help does not replace emergency fire or rescue services.",
        ],
        malayalamAdvice:
            "തീയോ തീപ്പൊരിയോ കണ്ടാൽ ഉടൻ വാഹനം നിർത്തി എൻജിൻ ഓഫ് ചെയ്ത് സുരക്ഷിത ദൂരത്തേക്ക് മാറുക. ബോണറ്റ് തുറക്കരുത്; അടിയന്തര സഹായത്തിന് പൊതു എമർജൻസി നമ്പറായ 112 / ഫയർ സർവീസ് വിളിക്കുക.",
        possibleCause: "Active electrical short circuit or ignited fluid/component leak.",
    },
    {
        id: "smoke_emission",
        label: "smoke_emission",
        urgency: "critical",
        callPublicEmergency: true,
        emergencyIssueCategory: "overheating",
        patterns: [
            /\b(?:smoke|smoking|thick\s+smoke|white\s+smoke|black\s+smoke|fumes\s+from\s+engine|smoke\s+is\s+coming)\b/i,
            /\b(?:puka|pukayunnu|puka\s+varunnu|bonnet\s+puka)\b/i,
            /(?:പുക)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:smoke|smoking|fumes)`, "i"),
            new RegExp(`(?:പുക|puka)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Pull over safely, switch off the ignition immediately, evacuate passengers clear of the vehicle, and stay upwind of smoke.",
            "Do NOT open the hood/bonnet while heavy smoke is emerging.",
            "If smoke worsens or fire threatens, contact public emergency services immediately (112) before requesting roadside recovery.",
        ],
        malayalamAdvice:
            "വാഹനത്തിൽ നിന്ന് പുക വരുന്നത് കണ്ടാൽ ഉടൻ സുരക്ഷിതമായി നിർത്തി എൻജിൻ ഓഫ് ചെയ്യുക, എല്ലാവരും പുറത്തിറങ്ങുക. കടുത്ത പുകയുണ്ടെങ്കിൽ പൊതു എമർജൻസി സർവീസ് (112) ബന്ധപ്പെടുക.",
        possibleCause: "Oil or coolant leaking onto hot exhaust/engine parts, electrical short, or severe thermal fault.",
    },
    {
        id: "fuel_leak",
        label: "fuel_leakage",
        urgency: "critical",
        callPublicEmergency: true,
        emergencyIssueCategory: "fuel",
        patterns: [
            /\b(?:fuel\s+leak(?:ing)?|petrol\s+leak(?:ing)?|diesel\s+leak(?:ing)?|gas\s+leak(?:ing)?|leaking\s+(?:fuel|petrol|diesel)|(?:strong\s+)?(?:petrol|fuel|diesel)\s+smell|fuel\s+dripping)\b/i,
            /\b(?:petrol\s+chorcha|diesel\s+chorcha|petrol\s+manam|fuel\s+manam|petrol\s+olikkunnu)\b/i,
            /(?:പെട്രോൾ\s*ചോർച്ച|ഡീസൽ\s*ചോർച്ച|ഇന്ധന\s*ചോർച്ച|പെട്രോൾ\s*മണം|ഫ്യൂവൽ\s*ലീക്ക്)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:fuel|petrol|diesel|gas)\\s*(?:leak|leaking|smell)?`, "i"),
            new RegExp(`(?:ചോർച്ച|മണം|chorcha|manam)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Stop the engine immediately and keep away from sparks, flames, hot exhaust components, and traffic.",
            "Do NOT crank or restart the vehicle.",
            "If fuel is spilling onto a public road or near fire risk, alert public emergency services immediately (112) alongside requesting roadside recovery.",
        ],
        malayalamAdvice:
            "ഇന്ധന ചോർച്ചയോ ശക്തമായ പെട്രോൾ/ഡീസൽ മണമോ ഉണ്ടെങ്കിൽ ഉടൻ എൻജിൻ ഓഫ് ചെയ്ത് തീപ്പൊരിയിൽ നിന്ന് അകന്നു നിൽക്കുക. വാഹനം സ്റ്റാർട്ട് ചെയ്യാൻ ശ്രമിക്കരുത്.",
        possibleCause: "Damaged fuel hose, loose injector/rail fitting, or tank seal failure.",
    },
    {
        id: "brake_failure",
        label: "brake_failure",
        urgency: "critical",
        callPublicEmergency: false,
        emergencyIssueCategory: "brake",
        patterns: [
            /\b(?:brake(?:s)?\s+(?:fail(?:ed)?|failure|is\s+not\s+working|are\s+not\s+working|not\s+working|stopped\s+working|gone|spongy\s+completely)|no\s+brakes|lost\s+brakes|pedal\s+(?:goes\s+)?to\s+the\s+floor|unable\s+to\s+stop)\b/i,
            /\b(?:brake\s+(?:poyi|pidikkunnilla|kittunnilla|nikkunnilla|work\s+aakunnilla))\b/i,
            /(?:ബ്രേക്ക്\s*(?:പോയി|ഫെയിൽ|കിട്ടുന്നില്ല|നിൽക്കുന്നില്ല|പിടിക്കുന്നില്ല|വർക്ക്\s*ചെയ്യുന്നില്ല))/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:brake(?:s)?\\s*(?:fail|failure|problem|problems|issue|issues)|brake\\s+trouble)`, "i"),
            new RegExp(`brakes?\\s+are\\s+(?:fine|working\\s+fine|okay|normal)`, "i"),
            new RegExp(`(?:ബ്രേക്ക്|brake)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Do NOT continue driving with failed or unresponsive brakes. Turn on hazard lights immediately.",
            "If moving, cautiously slow down using engine braking (downshifting) and controlled parking-brake application, and steer safely off the roadway.",
            "Request RoadAssist Emergency Assistance or flatbed towing instead of driving to a workshop.",
        ],
        malayalamAdvice:
            "ബ്രേക്ക് കിട്ടുന്നില്ലെങ്കിൽ ഒരിക്കലും വാഹനം തുടർന്ന് ഓടിക്കരുത്. ഹസാർഡ് ലൈറ്റ് ഓൺ ആക്കി സുരക്ഷിതമായി വശത്ത് നിർത്തി RoadAssist എമർജൻസി സഹായം ആവശ്യപ്പെടുക.",
        possibleCause: "Hydraulic brake fluid loss, master cylinder failure, burst line, or severe brake overheating.",
    },
    {
        id: "steering_failure",
        label: "steering_failure",
        urgency: "critical",
        callPublicEmergency: false,
        emergencyIssueCategory: "accident",
        patterns: [
            /\b(?:steering\s+(?:is\s+)?(?:locked|lock|failed|stuck|not\s+working|jammed)|lost\s+steering|cannot\s+steer|unable\s+to\s+steer)\b/i,
            /\b(?:steering\s+(?:lock\s+aayi|thiriyunnilla|poyi))\b/i,
            /(?:സ്റ്റിയറിംഗ്\s*(?:ലോക്ക്|തിരിയുന്നില്ല|പണിമുടക്കി|നഷ്ടപ്പെട്ടു))/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:steering\\s*(?:lock|problem|issue|failure))`, "i"),
            new RegExp(`(?:സ്റ്റിയറിംഗ്|steering)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Turn on hazard lights, smoothly brake to a safe stop off the road, and switch off the ignition once stationary.",
            "Do NOT attempt to drive until a mechanic inspects steering column lock, belt, rack, or power-assist failure.",
        ],
        malayalamAdvice:
            "സ്റ്റിയറിംഗ് ലോക്ക് ആകുകയോ തിരിയാതിരിക്കുകയോ ചെയ്താൽ ഹസാർഡ് ലൈറ്റ് ഓൺ ആക്കി സുരക്ഷിതമായി നിർത്തി എമർജൻസി മെക്കാനിക് സഹായം തേടുക.",
        possibleCause: "Steering lock engagement, serpentine belt snap, rack seizure, or power steering failure.",
    },
    {
        id: "electrical_burning",
        label: "electrical_burning_smell",
        urgency: "critical",
        callPublicEmergency: false,
        emergencyIssueCategory: "electrical",
        patterns: [
            /\b(?:burning\s+smell|burnt\s+smell|burning\s+wire(?:s)?|burning\s+plastic|electrical\s+burning|melted\s+wire|battery\s+smoking)\b/i,
            /\b(?:karinja\s+manam|wire\s+katthunna|electrical\s+short)\b/i,
            /(?:കരിഞ്ഞ\s*മണം|വയർ\s*കത്തുന്ന|ഷോർട്ട്\s*സർക്യൂട്ട്)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:burning|burnt|short\\s*circuit)`, "i"),
            new RegExp(`(?:കരിഞ്ഞ\\s*മണം|karinja\\s*manam)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Pull over safely, turn off the ignition immediately, and keep away from wiring or EV high-voltage components.",
            "Do NOT drive further until electrical wiring is inspected; exit the vehicle if heat or smell persists.",
        ],
        malayalamAdvice:
            "കരിഞ്ഞ മണമോ വയർ ചൂടാകുന്നതോ ശ്രദ്ധയിൽപ്പെട്ടാൽ ഉടൻ വാഹനം നിർത്തി എൻജിൻ ഓഫ് ചെയ്യുക.",
        possibleCause: "Overheated wiring harness, alternator/battery short circuit, or insulation melting.",
    },
    {
        id: "severe_overheating",
        label: "severe_overheating",
        urgency: "critical",
        callPublicEmergency: false,
        emergencyIssueCategory: "overheating",
        patterns: [
            /\b(?:(?:engine\s+is\s+)?overheating\s+badly|severe(?:ly)?\s+overheating|steam\s+(?:is\s+)?(?:coming\s+)?from\s+(?:the\s+)?(?:hood|bonnet|engine)|coolant\s+boiling|engine\s+boiling|red\s+temperature\s+warning|temp\s+gauge\s+(?:in\s+)?red)\b/i,
            /\b(?:engine\s+nannayi\s+choodakunnu|aavi\s+varunnu|radiator\s+aavi|coolant\s+thilakkunnu)\b/i,
            /(?:എൻജിൻ\s*(?:വളരെ\s*)?ചൂടാകുന്നു|ആവി\s*വരുന്നു|കൂളന്റ്\s*തിളക്കുന്നു|ഓവർഹീറ്റ്)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:overheating|steam|boiling)`, "i"),
            new RegExp(`(?:ചൂട്|ആവി|aavi)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Pull over safely and shut off the engine immediately to prevent severe engine damage or steam burns.",
            "Do NOT open the radiator or coolant cap while the engine is hot—pressurized steam can cause serious burns.",
        ],
        malayalamAdvice:
            "എൻജിൻ അമിതമായി ചൂടാകുകയോ ആവി വരികയോ ചെയ്താൽ ഉടൻ വാഹനം നിർത്തി എൻജിൻ ഓഫ് ചെയ്യുക. ചൂടുള്ളപ്പോൾ റേഡിയേറ്റർ ക്യാപ് തുറക്കരുത്.",
        possibleCause: "Coolant loss, burst hose, radiator fan failure, water pump fault, or stuck thermostat.",
    },
    {
        id: "serious_accident",
        label: "serious_accident",
        urgency: "critical",
        callPublicEmergency: true,
        emergencyIssueCategory: "accident",
        patterns: [
            /\b(?:accident|serious\s+crash|car\s+crash|bike\s+crash|collision|airbag(?:s)?\s+deployed|rolled\s+over|injured)\b/i,
            /\b(?:apakatam|apagadam|accident\s+aayi|idichu)\b/i,
            /(?:അപകടം|വലിയ\s*അപകടം|ഇടിച്ചു|എയർബാഗ്\s*തുറന്നു|പരിക്കേറ്റു)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:accident|crash|collision|injury|injured)`, "i"),
            new RegExp(`(?:അപകടം|apakatam|apagadam)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Check yourself and passengers for injuries first and move away from traffic if safe.",
            "Contact public emergency services (Police / Ambulance: 112 / 108) immediately if anyone is injured or roadway danger exists—RoadAssist does not replace emergency medical or police dispatch.",
            "Use RoadAssist Emergency Assistance for vehicle recovery or towing only after people are safe.",
        ],
        malayalamAdvice:
            "അപകടമോ പരിക്കോ ഉണ്ടെങ്കിൽ ആദ്യം സുരക്ഷിത സ്ഥാനത്തേക്ക് മാറി 112 / 108 (പോലീസ് / ആംബുലൻസ്) വിളിക്കുക.",
        possibleCause: "Collision damage affecting chassis, fluid containment, steering, or electrical safety.",
    },
    {
        id: "dangerous_tyre_damage",
        label: "dangerous_tyre_damage",
        urgency: "high",
        callPublicEmergency: false,
        emergencyIssueCategory: "flat_tyre",
        patterns: [
            /\b(?:tyre\s+burst|tire\s+burst|blowout|sidewall\s+tear|tyre\s+shredded|tire\s+shredded|wheel\s+loose|lug\s+nuts\s+missing)\b/i,
            /\b(?:tyre\s+potti|tire\s+potti|tyre\s+keeri)\b/i,
            /(?:ടയർ\s*പൊട്ടി|ചക്രം\s*ഊരി|ടയർ\s*കീറി)/,
        ],
        negatedPatterns: [
            new RegExp(`${NEGATION_PREFIX_EN}(?:tyre|tire)\\s*(?:burst|damage)|no\\s+blowout`, "i"),
            new RegExp(`(?:ടയർ|tyre|tire)\\s*${NEGATION_SUFFIX_ML_MANGLISH}`, "i"),
        ],
        safetyAdvice: [
            "Do NOT continue driving on a burst or shredded tyre—pull safely onto level ground clear of traffic and turn on hazard lights.",
            "Keep passengers outside active traffic lanes while waiting for roadside assistance.",
        ],
        malayalamAdvice:
            "ടയർ പൊട്ടിയാൽ വാഹനം തുടർന്ന് ഓടിക്കരുത്; സുരക്ഷിതമായി വശത്ത് നിർത്തി ഹസാർഡ് ലൈറ്റ് ഓൺ ചെയ്യുക.",
        possibleCause: "Tyre blowout, severe sidewall failure, or loose wheel hub fasteners.",
    },
];

const URGENCY_RANK: Record<AssistantUrgency, number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
};

const EMERGENCY_KEYWORD_HINTS: ReadonlyArray<{
    category: EmergencyIssueCategory;
    keywords: readonly string[];
}> = [
    { category: "battery", keywords: ["battery", "jumpstart"] },
    { category: "flat_tyre", keywords: ["tyre", "tire", "puncture", "wheel"] },
    { category: "brake", keywords: ["brake"] },
    { category: "overheating", keywords: ["overheat", "coolant", "radiator"] },
    { category: "fuel", keywords: ["fuel", "petrol", "diesel"] },
    {
        category: "electrical",
        keywords: ["electrical", "wiring", "alternator", "starter", "ev", "charging"],
    },
    { category: "accident", keywords: ["accident", "towing", "tow", "recovery", "steering"] },
    { category: "engine", keywords: ["engine", "mechanical"] },
    { category: "noise", keywords: ["noise", "vibration", "inspection", "diagnostic"] },
];

export interface SafetyEvaluationResult {
    safetyAlert: AssistantSafetyAlertDTO;
    minimumUrgency: AssistantUrgency;
    safetyGuidance: string[];
    matchedRules: readonly SafetySignalRule[];
    preferMalayalam: boolean;
}

export class VehicleSafetyRuleEvaluator {
    evaluate(
        currentMessage: string,
        history: readonly ConversationMessageDTO[] = []
    ): SafetyEvaluationResult {
        const userHistoryTexts = history
            .filter((entry) => entry.role === "user")
            .slice(-6)
            .map((entry) => entry.content);

        const textsToInspect = [currentMessage, ...userHistoryTexts];
        const matchedRules: SafetySignalRule[] = [];
        const seenRuleIds = new Set<string>();

        for (const text of textsToInspect) {
            const clauses = text
                .split(CLAUSE_SPLIT_REGEX)
                .map((c) => c.trim())
                .filter(Boolean);

            for (const clause of clauses) {
                if (
                    HYPOTHETICAL_CLAUSE_REGEX.test(clause) &&
                    !ACTIVE_SYMPTOM_ANCHOR_REGEX.test(clause)
                ) {
                    continue;
                }

                for (const rule of SAFETY_RULES) {
                    if (seenRuleIds.has(rule.id)) {
                        continue;
                    }
                    const matchesPositive = rule.patterns.some((pattern) =>
                        pattern.test(clause)
                    );
                    if (!matchesPositive) {
                        continue;
                    }
                    const matchesNegation = rule.negatedPatterns.some((pattern) =>
                        pattern.test(clause)
                    );
                    if (matchesNegation) {
                        continue;
                    }
                    seenRuleIds.add(rule.id);
                    matchedRules.push(rule);
                }
            }
        }

        const preferMalayalam =
            /[\u0d00-\u0d7f]/.test(currentMessage) ||
            /\b(?:poyi|pidikkunnilla|kittunnilla|varunnu|puka|thee|potti|manam|illa|aakunnu)\b/i.test(
                currentMessage
            );

        let minimumUrgency: AssistantUrgency = "low";
        let callPublicEmergency = false;
        let emergencyIssueCategory: EmergencyIssueCategory | undefined;
        const adviceSet = new Set<string>();

        for (const rule of matchedRules) {
            if (URGENCY_RANK[rule.urgency] > URGENCY_RANK[minimumUrgency]) {
                minimumUrgency = rule.urgency;
            }
            if (rule.callPublicEmergency) {
                callPublicEmergency = true;
            }
            if (!emergencyIssueCategory) {
                emergencyIssueCategory = rule.emergencyIssueCategory;
            }
            if (preferMalayalam) {
                adviceSet.add(rule.malayalamAdvice);
            }
            for (const advice of rule.safetyAdvice) {
                adviceSet.add(advice);
            }
        }

        const isCritical = matchedRules.some((r) => r.urgency === "critical");
        const requiresEmergencyAssistance =
            isCritical || matchedRules.some((r) => r.urgency === "high");

        return {
            minimumUrgency,
            safetyGuidance: [...adviceSet],
            matchedRules,
            preferMalayalam,
            safetyAlert: {
                isCritical,
                callPublicEmergency,
                requiresEmergencyAssistance,
                ...(emergencyIssueCategory !== undefined
                    ? { emergencyIssueCategory }
                    : {}),
                matchedSignals: matchedRules.map((r) => r.label),
            },
        };
    }

    validateAndEnrichRecommendations(
        rawRecommendations: readonly ServiceRecommendationDTO[],
        activeCategories: readonly MechanicCategory[],
        safetyEvaluation: SafetyEvaluationResult
    ): ServiceRecommendationDTO[] {
        const activeCategoryMap = new Map<string, MechanicCategory>();
        for (const category of activeCategories) {
            if (category.id && category.isActive) {
                activeCategoryMap.set(category.id, category);
            }
        }

        const validated: ServiceRecommendationDTO[] = [];
        const dedupeKeys = new Set<string>();

        for (const rec of rawRecommendations) {
            const parent = activeCategoryMap.get(rec.categoryId);
            if (!parent || !parent.id) {
                continue;
            }

            let resolvedSubName: string | undefined;
            let validatedSubId: string | undefined;

            if (rec.subcategoryId !== undefined) {
                const subMatch = parent.subcategories.find(
                    (sub) => sub.id === rec.subcategoryId && sub.isActive
                );
                if (!subMatch || !subMatch.id) {
                    continue;
                }
                validatedSubId = subMatch.id;
                resolvedSubName = subMatch.name;
            }

            const dedupeKey = `${parent.id}:${validatedSubId ?? ""}`;
            if (dedupeKeys.has(dedupeKey)) {
                continue;
            }
            dedupeKeys.add(dedupeKey);

            const emergencyIssueCategory =
                safetyEvaluation.safetyAlert.emergencyIssueCategory ??
                this.inferEmergencyIssueCategory(
                    `${parent.name} ${resolvedSubName ?? ""}`
                );

            validated.push({
                categoryId: parent.id,
                categoryName: parent.name,
                ...(validatedSubId !== undefined
                    ? { subcategoryId: validatedSubId }
                    : {}),
                ...(resolvedSubName !== undefined
                    ? { subcategoryName: resolvedSubName }
                    : {}),
                reason: rec.reason,
                recommendedFlow: safetyEvaluation.safetyAlert
                    .requiresEmergencyAssistance
                    ? "emergency"
                    : "scheduled",
                emergencyIssueCategory,
            });
        }

        return validated;
    }

    buildCriticalFallbackResult(
        safetyEvaluation: SafetyEvaluationResult,
        activeCategories: readonly MechanicCategory[]
    ): VehicleAnalysisResult {
        const defaultSafetyAdvice =
            safetyEvaluation.safetyGuidance.length > 0
                ? safetyEvaluation.safetyGuidance
                : [
                      "Stop driving if you feel unsafe, pull over clear of traffic, and turn on hazard lights.",
                      "Request RoadAssist Emergency Assistance or contact public emergency services if anyone is in danger.",
                  ];

        const possibleCauses = safetyEvaluation.matchedRules.map(
            (rule) => rule.possibleCause
        );
        const recommendations = this.matchFallbackCategories(
            safetyEvaluation,
            activeCategories
        );

        let emergencyHeadline: string;
        if (safetyEvaluation.preferMalayalam) {
            emergencyHeadline = safetyEvaluation.safetyAlert.callPublicEmergency
                ? "ഗുരുതരമായ സുരക്ഷാ മുന്നറിയിപ്പ് (Critical Safety Warning): ഉടൻ വാഹനം നിർത്തി സുരക്ഷിത സ്ഥലത്തേക്ക് മാറുക. തീ, ഇന്ധന ചോർച്ച, അല്ലെങ്കിൽ പരിക്ക് ഉണ്ടെങ്കിൽ ആദ്യം പൊതു എമർജൻസി നമ്പറായ 112 വിളിക്കുക."
                : "അപകടസാധ്യതയുള്ള വാഹന തകരാർ ശ്രദ്ധയിൽപ്പെട്ടു: വാഹനം തുടർന്ന് ഓടിക്കാതെ സുരക്ഷിതമായി നിർത്തി RoadAssist എമർജൻസി സഹായം ഉപയോഗിക്കുക.";
        } else {
            emergencyHeadline = safetyEvaluation.safetyAlert.callPublicEmergency
                ? "Critical safety warning detected. Prioritize human safety immediately and call public emergency services (e.g., 112 / fire / ambulance) if fire, fuel spill, or injury is present—RoadAssist does not replace public emergency services."
                : "Potentially critical vehicle condition detected. Pull over safely, do not attempt dangerous roadside repairs or continue driving, and request RoadAssist Emergency Assistance.";
        }

        const followUpQuestion = safetyEvaluation.preferMalayalam
            ? "നിങ്ങളും യാത്രക്കാരും ഇപ്പോൾ ട്രാഫിക്കിൽ നിന്ന് മാറി സുരക്ഷിത സ്ഥലത്താണോ?"
            : "Are you and any passengers currently stopped in a safe location away from traffic?";

        return {
            message: emergencyHeadline,
            possibleCauses:
                possibleCauses.length > 0
                    ? possibleCauses
                    : ["Potentially hazardous mechanical or electrical fault."],
            followUpQuestions: [followUpQuestion],
            recommendations,
            urgency: safetyEvaluation.minimumUrgency,
            safetyAdvice: defaultSafetyAdvice,
        };
    }

    enforceFinalResult(
        aiResult: VehicleAnalysisResult,
        activeCategories: readonly MechanicCategory[],
        safetyEvaluation: SafetyEvaluationResult
    ): { result: VehicleAnalysisResult; safetyAlert: AssistantSafetyAlertDTO } {
        const finalUrgency =
            URGENCY_RANK[safetyEvaluation.minimumUrgency] >
            URGENCY_RANK[aiResult.urgency]
                ? safetyEvaluation.minimumUrgency
                : aiResult.urgency;

        const isCritical =
            safetyEvaluation.safetyAlert.isCritical ||
            finalUrgency === "critical";
        const requiresEmergencyAssistance =
            safetyEvaluation.safetyAlert.requiresEmergencyAssistance ||
            finalUrgency === "high" ||
            finalUrgency === "critical";

        const syncedSafetyAlert: AssistantSafetyAlertDTO = {
            ...safetyEvaluation.safetyAlert,
            isCritical,
            requiresEmergencyAssistance,
        };

        const effectiveSafety: SafetyEvaluationResult = {
            ...safetyEvaluation,
            safetyAlert: syncedSafetyAlert,
        };

        const filteredAiAdvice = isCritical
            ? aiResult.safetyAdvice.filter(
                  (line) => !this.isContradictoryAdvice(line)
              )
            : aiResult.safetyAdvice;

        const mergedSafetyAdvice: string[] = [];
        const seenAdvice = new Set<string>();
        for (const item of [
            ...safetyEvaluation.safetyGuidance,
            ...filteredAiAdvice,
        ]) {
            const normalized = item.trim();
            if (normalized && !seenAdvice.has(normalized.toLowerCase())) {
                seenAdvice.add(normalized.toLowerCase());
                mergedSafetyAdvice.push(normalized);
            }
        }

        let safeMessage = aiResult.message;
        if (isCritical && this.isContradictoryAdvice(safeMessage)) {
            safeMessage =
                "Critical safety override: Do NOT drive this vehicle while this hazard persists. Follow the urgent safety instructions below first.\n\n" +
                safeMessage;
        }

        const validatedRecommendations = this.validateAndEnrichRecommendations(
            aiResult.recommendations,
            activeCategories,
            effectiveSafety
        );

        return {
            result: {
                message: safeMessage,
                possibleCauses: aiResult.possibleCauses,
                followUpQuestions: aiResult.followUpQuestions,
                recommendations: validatedRecommendations,
                urgency: finalUrgency,
                safetyAdvice: mergedSafetyAdvice,
            },
            safetyAlert: syncedSafetyAlert,
        };
    }

    private isContradictoryAdvice(text: string): boolean {
        if (SAFE_NEGATION_OF_DRIVING_REGEX.test(text)) {
            return false;
        }
        return CONTRADICTORY_ADVICE_REGEX.test(text);
    }

    private matchFallbackCategories(
        safetyEvaluation: SafetyEvaluationResult,
        activeCategories: readonly MechanicCategory[]
    ): ServiceRecommendationDTO[] {
        const issue = safetyEvaluation.safetyAlert.emergencyIssueCategory;
        if (!issue) {
            return [];
        }
        const hint = EMERGENCY_KEYWORD_HINTS.find((entry) => entry.category === issue);
        const keywords = hint?.keywords ?? [];
        const matched: ServiceRecommendationDTO[] = [];

        for (const category of activeCategories) {
            if (!category.id || !category.isActive) {
                continue;
            }
            const haystack = `${category.name} ${category.slug} ${category.description ?? ""}`.toLowerCase();
            if (keywords.some((kw) => haystack.includes(kw))) {
                matched.push({
                    categoryId: category.id,
                    categoryName: category.name,
                    reason: "Recommended RoadAssist category for the detected emergency symptom.",
                    recommendedFlow: "emergency",
                    emergencyIssueCategory: issue,
                });
                if (matched.length >= 2) {
                    break;
                }
            }
        }

        return matched;
    }

    private inferEmergencyIssueCategory(text: string): EmergencyIssueCategory {
        const normalized = text.toLowerCase();
        for (const hint of EMERGENCY_KEYWORD_HINTS) {
            if (hint.keywords.some((kw) => normalized.includes(kw))) {
                return hint.category;
            }
        }
        return "other";
    }
}
