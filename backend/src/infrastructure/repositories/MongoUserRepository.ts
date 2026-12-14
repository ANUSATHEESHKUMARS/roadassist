import { Types } from "mongoose";
import {
    IUserRepository,
    type RestoreAdminAccessParams,
    type SuspendAdminAccessParams,
} from "../../domain/repositories/IUserRepository.ts";
import { UserModel } from "../databases/models/UserModel.js";
import { User, UserRole, AuthProvider, AccountStatus } from "../../domain/User/entities/User.ts";
import { UserMapper } from "../../application/mappers/UserMapper.js";
import { ITransactionContext } from "../databases/interface/ITransactionContext.js";
import { MongoTransactionContext } from "../databases/MongoTransactionContext.js";


export class MongoUserRepository implements IUserRepository {

   async save(user: User): Promise<User> {

      const userData: {
         fullName: string;
         email: string;
         phoneNumber: string;
         roles: UserRole[];
         activeRole:UserRole;
         authProvider: AuthProvider;
         password?: string;
         googleId?: string;
      } = {
         fullName: user.fullName,
         email: user.email,
         phoneNumber: user.phoneNumber,
         roles: user.roles,
         activeRole:user.activeRole,
         authProvider: user.authProvider
      };

      const password = user.getpassword();

      if (password !== undefined) {
         userData.password = password;
      }

      if (user.googleId !== undefined) {
         userData.googleId = user.googleId;
      }

      const savedUser = await UserModel.create(userData);

      user.userId = savedUser._id.toString();

      return user;
   }

   async findbyemail(email: string): Promise<User | null> {
      const userDocument = await UserModel.findOne({ email })
      if (!userDocument) {
         return null
      }
      return UserMapper.toDomain(userDocument)
   }
   async findAll(): Promise<User[]> {
      const users = await UserModel.find().select("-password")
      return users.map((user) => {
         return UserMapper.toDomain(user)
      })
   }
   async createGoogleUser(data: { fullName: string; email: string; googleId: string; }): Promise<User> {
      const userDocument = await UserModel.create({
         fullName: data.fullName,
         email: data.email,
         roles: ["user"],
         activeRole: "user",
         status: "active",
         googleId: data.googleId,
         authProvider: "GOOGLE"
      })
      return UserMapper.toDomain(userDocument)
   }
   async findById(userId: string): Promise<User | null> {
      const userDocument = await UserModel.findById(userId);

      if (!userDocument) {
         return null;
      }

      return UserMapper.toDomain(userDocument);
   }
   async updateStatus(userId: string, status: AccountStatus): Promise<User | null> {
      const updatedDocument = await UserModel.findByIdAndUpdate(userId, {
         $set: { status }
      }, { new: true, runValidators: true }).exec()
      if (!updatedDocument) {
         return null
      }
      return UserMapper.toDomain(updatedDocument)
   }
   async updatePassword(userId: string, passwordHash: string): Promise<User | null> {
      const updatedDocument = await UserModel.findByIdAndUpdate(userId, {
         $set: {
            password: passwordHash
         }
      }, {
         new: true,
         runValidators: true
      }).exec();
      if (!updatedDocument) {
         return null
      }
      return UserMapper.toDomain(updatedDocument)
   }
 async addRole(
    userId: string,
    role: UserRole,
    transaction?: ITransactionContext
): Promise<User | null> {

    const session = transaction instanceof MongoTransactionContext
        ? transaction.session
        : undefined;

    const updatedDocument = await UserModel.findByIdAndUpdate(
        userId,
        {
            $addToSet: { roles: role }
        },
        {
            new: true,
            runValidators: true,
            ...(session && { session })
        } 
    ).exec();

    if (!updatedDocument) {
        return null;
    }

    return UserMapper.toDomain(updatedDocument);
}
   async updateActiveRole(userId: string, role: UserRole): Promise<User | null> {
      const updatedDocument = await UserModel.findOneAndUpdate({
         _id: userId,
         roles: role
      }, {
         $set: { activeRole: role }
      }, { new: true, runValidators: true }).exec()

      if (!updatedDocument) {
         return null
      }
      return UserMapper.toDomain(updatedDocument)
   }

   async findByIds(userIds: string[]): Promise<User[]> {
      if (userIds.length === 0) {
         return [];
      }
      const documents = await UserModel.find({
         _id: { $in: userIds }
      }).select("-password").exec();

      return documents.map((doc) => UserMapper.toDomain(doc));
   }

   async findIdsByNameSearch(searchTerm: string): Promise<string[]> {
      const trimmed = searchTerm.trim();
      if (!trimmed) {
         return [];
      }
      const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const documents = await UserModel.find(
         { fullName: { $regex: escaped, $options: "i" } },
         { _id: 1 }
      )
         .limit(100)
         .exec();

      return documents.map((doc) => doc._id.toString());
   }

   async suspendAdminAccess(
      params: SuspendAdminAccessParams
   ): Promise<User | null> {
      if (!Types.ObjectId.isValid(params.userId) || !Types.ObjectId.isValid(params.actorId)) {
         return null;
      }

      const setFields: Record<string, unknown> = {
         adminSuspended: true,
         adminSuspensionReason: params.reason,
         adminSuspendedAt: params.now,
         adminSuspendedBy: new Types.ObjectId(params.actorId),
      };

      if (params.fallbackActiveRole) {
         setFields.activeRole = params.fallbackActiveRole;
      }

      const updated = await UserModel.findOneAndUpdate(
         {
            _id: new Types.ObjectId(params.userId),
            roles: params.fallbackActiveRole
               ? { $all: ["admin", params.fallbackActiveRole] }
               : "admin",
            adminSuspended: { $ne: true },
         },
         { $set: setFields },
         { new: true, runValidators: true }
      ).exec();

      return updated ? UserMapper.toDomain(updated) : null;
   }

   async restoreAdminAccess(
      params: RestoreAdminAccessParams
   ): Promise<User | null> {
      if (!Types.ObjectId.isValid(params.userId) || !Types.ObjectId.isValid(params.actorId)) {
         return null;
      }

      const updated = await UserModel.findOneAndUpdate(
         {
            _id: new Types.ObjectId(params.userId),
            roles: "admin",
            adminSuspended: true,
         },
         {
            $set: {
               adminSuspended: false,
               adminRestorationReason: params.reason,
               adminRestoredAt: params.now,
               adminRestoredBy: new Types.ObjectId(params.actorId),
            },
         },
         { new: true, runValidators: true }
      ).exec();

      return updated ? UserMapper.toDomain(updated) : null;
   }
}


