import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';

import { Branch } from '../entities/branch.entity';
import { User } from '../entities/user.entity';
import { isUniqueViolation } from '../common/crypto';
import { hashPassword } from '../common/password';
import { generatePassword } from '../common/venue-utils';

@Injectable()
export class AdminStaffService {
  constructor(
    @InjectRepository(User)
    private users: Repository<User>,

    @InjectRepository(Branch)
    private branches: Repository<Branch>,
  ) {}

  private async branchOrFail(branchId: string) {
    const branch = await this.branches.findOne({
      where: { id: branchId },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    return branch;
  }

  private async staffOrFail(staffId: string) {
    const staff = await this.users.findOne({
      where: {
        username: staffId,
        role: 'staff',
      },
    });

    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }

    return staff;
  }

  // List all employees belonging to one branch.
  async listForBranch(branchId: string) {
    await this.branchOrFail(branchId);

    const staff = await this.users.find({
      where: {
        branchId,
        role: 'staff',
      },
      order: {
        createdAt: 'ASC',
      },
    });

    return staff.map((member) => ({
      id: member.id,
      name: member.name,
      staffId: member.username,
      branchId: member.branchId,
      isActive: member.isActive,
      lastLoginAt: member.lastLoginAt,
      createdAt: member.createdAt,
    }));
  }

  // Create an individual employee with a unique Staff ID.
  async create(branchId: string, name: string) {
    await this.branchOrFail(branchId);

    const employeeName = name?.trim();

    if (!employeeName || employeeName.length > 100) {
      throw new BadRequestException(
        'Enter an employee name (maximum 100 characters)',
      );
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const staffId = `STF-${randomBytes(4).toString('hex').toUpperCase()}`;

      try {
        const employee = this.users.create({
          restaurantId: (await this.branchOrFail(branchId)).restaurantId,
          branchId,
          name: employeeName,
          email: null,
          username: staffId,
          passwordHash: null,
          role: 'staff',
          isActive: true,
        });

        const saved = await this.users.save(employee);

        return {
          id: saved.id,
          name: saved.name,
          staffId: saved.username,
          branchId: saved.branchId,
          isActive: saved.isActive,
        };
      } catch (error) {
        if (isUniqueViolation(error)) {
          continue;
        }

        throw error;
      }
    }

    throw new ConflictException(
      'Could not generate a unique Staff ID. Please try again.',
    );
  }

  // Generate or reset the one shared password for the branch.
  async resetBranchPassword(branchId: string) {
    const branch = await this.branchOrFail(branchId);

    const password = generatePassword(10);

    await this.branches.update(branchId, {
      staffPasswordHash: await hashPassword(password),
    });

    return {
      branchId: branch.id,
      branchName: branch.branchName,
      password,
      message: 'Shared branch password updated successfully',
    };
  }

  // Activate or deactivate only one employee.
  async setActive(staffId: string, isActive: boolean) {
    const staff = await this.staffOrFail(staffId);

    await this.users.update(staff.id, { isActive });

    return {
      staffId: staff.username,
      name: staff.name,
      isActive,
      message: isActive
        ? 'Staff member activated successfully'
        : 'Staff member deactivated successfully',
    };
  }
}