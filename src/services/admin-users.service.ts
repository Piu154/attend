import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, IsNull } from 'typeorm';
import * as argon2 from 'argon2';

import {
  AdminUser,
  AdminRole,
} from '../entities/admin-user.entity';

import { AdminSession } from '../entities/admin-session.entity';
import { AdminActivityLog } from '../entities/admin-activity-log.entity';

import {
  CreateAdminUserDto,
  UpdateAdminUserDto,
} from '../dto/admin-user.dto';

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(AdminUser)
    private readonly users: Repository<AdminUser>,

    // @InjectRepository(AdminSession)
    // private readonly sessions: Repository<AdminSession>,

    @InjectRepository(AdminActivityLog)
    private readonly logs: Repository<AdminActivityLog>,

    private readonly ds: DataSource,
  ) {}

  private async log(
    adminId: string,
    action: string,
    req: any,
    metadata?: Record<string, unknown>,
  ) {
    await this.logs.save(
      this.logs.create({
        adminId,
        action,
        ipAddress: req.ip || null,
        userAgent: req.headers['user-agent'] || null,
        metadata: metadata || null,
      }),
    );
  }

  async list() {
    return this.users.find({
      select: [
        'id',
        'email',
        'fullName',
        'role',
        'isActive',
        'lastLoginAt',
        'createdAt',
      ],
      order: { createdAt: 'DESC' },
    });
  }

  async getById(id: string) {
    const admin = await this.users.findOne({
      where: { id },
      select: [
        'id',
        'email',
        'fullName',
        'role',
        'isActive',
        'lastLoginAt',
        'createdAt',
        'updatedAt',
      ],
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    return admin;
  }

  async create(dto: CreateAdminUserDto, req: any) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.users.findOne({
      where: { email },
    });

    if (existing) {
      throw new ConflictException('Email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);

    const admin = this.users.create({
      email,
      fullName: dto.fullName.trim(),
      passwordHash,
      role: AdminRole.VENUE_MANAGER,
      isActive: true,
    });

    const saved = await this.users.save(admin);

    await this.log(
      req.admin.id,
      'ADMIN_CREATED',
      req,
      {
        targetAdminId: saved.id,
        email: saved.email,
      },
    );

    return {
      message: 'Admin created successfully',
      admin: {
        id: saved.id,
        email: saved.email,
        fullName: saved.fullName,
        role: saved.role,
        isActive: saved.isActive,
      },
    };
  }

  async update(
    id: string,
    dto: UpdateAdminUserDto,
    req: any,
  ) {
    const admin = await this.users.findOne({
      where: { id },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    if (dto.email) {
      const email = dto.email.trim().toLowerCase();

      const existing = await this.users.findOne({
        where: { email },
      });

      if (existing && existing.id !== id) {
        throw new ConflictException('Email already exists');
      }

      admin.email = email;
    }

    if (dto.fullName !== undefined) {
      admin.fullName = dto.fullName.trim();
    }

    await this.users.save(admin);

    await this.log(
      req.admin.id,
      'ADMIN_UPDATED',
      req,
      { targetAdminId: id },
    );

    return {
      message: 'Admin updated successfully',
      admin: await this.getById(id),
    };
  }

  async setStatus(
    id: string,
    isActive: boolean,
    req: any,
  ) {
    const target = await this.users.findOne({
      where: { id },
    });

    if (!target) {
      throw new NotFoundException('Admin not found');
    }

    if (req.admin.id === id && !isActive) {
      throw new BadRequestException(
        'You cannot deactivate your own account',
      );
    }

    if (
      target.role === AdminRole.SUPER_ADMIN &&
      target.isActive &&
      !isActive
    ) {
      await this.ds.transaction(async manager => {
        const superAdmins = await manager
          .getRepository(AdminUser)
          .createQueryBuilder('admin')
          .setLock('pessimistic_write')
          .where('admin.role = :role', {
            role: AdminRole.SUPER_ADMIN,
          })
          .andWhere('admin.isActive = true')
          .getMany();

        if (superAdmins.length <= 1) {
          throw new BadRequestException(
            'Cannot deactivate the last active Super Admin',
          );
        }

        await manager.getRepository(AdminUser).update(id, {
          isActive: false,
        });

     await manager.getRepository(AdminSession).update(
  {
    adminId: id,
    revokedAt: IsNull(),
  },
  {
    revokedAt: new Date(),
  },
);
      });
    } else {
      await this.ds.transaction(async manager => {
        await manager.getRepository(AdminUser).update(id, {
          isActive,
        });

        if (!isActive) {
        await manager.getRepository(AdminSession).update(
  {
    adminId: id,
    revokedAt: IsNull(),
  },
  {
    revokedAt: new Date(),
  },
);
        }
      });
    }

    await this.log(
      req.admin.id,
      isActive ? 'ADMIN_ACTIVATED' : 'ADMIN_DEACTIVATED',
      req,
      { targetAdminId: id },
    );

    return {
      message: isActive
        ? 'Admin activated successfully'
        : 'Admin deactivated successfully',
      id,
      isActive,
    };
  }

  async remove(id: string, req: any) {
    if (req.admin.id === id) {
      throw new BadRequestException(
        'You cannot delete your own account',
      );
    }

    const target = await this.users.findOne({
      where: { id },
    });

    if (!target) {
      throw new NotFoundException('Admin not found');
    }

    if (
      target.role === AdminRole.SUPER_ADMIN &&
      target.isActive
    ) {
      await this.ds.transaction(async manager => {
        const superAdmins = await manager
          .getRepository(AdminUser)
          .createQueryBuilder('admin')
          .setLock('pessimistic_write')
          .where('admin.role = :role', {
            role: AdminRole.SUPER_ADMIN,
          })
          .andWhere('admin.isActive = true')
          .getMany();

        if (superAdmins.length <= 1) {
          throw new BadRequestException(
            'Cannot delete the last active Super Admin',
          );
        }

        await manager.getRepository(AdminUser).delete(id);
      });
    } else {
      await this.users.delete(id);
    }

    await this.log(
      req.admin.id,
      'ADMIN_DELETED',
      req,
      {
        targetAdminId: id,
        email: target.email,
      },
    );

    return {
      message: 'Admin deleted successfully',
    };
  }
}