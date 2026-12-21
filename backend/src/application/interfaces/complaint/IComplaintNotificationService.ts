import type { Complaint } from "../../../domain/complaint/Complaint.js";
import type {
    DisciplinaryAction,
    MechanicOperationalStatus,
} from "../../../domain/complaint/ComplaintTypes.js";

export interface IComplaintNotificationService {
    notifyComplaintSubmitted(complaint: Complaint): Promise<void>;

    notifyInvestigationClaimed(complaint: Complaint): Promise<void>;

    notifyMechanicResponseRequested(complaint: Complaint): Promise<void>;

    notifyMechanicResponseSubmitted(complaint: Complaint): Promise<void>;

    notifyComplaintDismissed(complaint: Complaint): Promise<void>;

    notifyComplaintSubstantiatedAndDisciplinaryApplied(params: {
        complaint: Complaint;
        disciplinaryAction: DisciplinaryAction;
        violationNumber: number;
        operationalStatus: MechanicOperationalStatus;
        suspendedUntil?: Date;
    }): Promise<void>;
}

