import "server-only";

import { requireAuth } from "@/server/auth";
import { NotFoundError } from "@/server/http";
import { classModel } from "@/server/models/class";
import { requireClassAdmin, requireClassMember, requireSuperadmin } from "@/server/permissions";
import {
  classRequestQuerySchema,
  classStyleSchema,
  createClassSchema,
  type ClassDto,
  type ClassRequestDto,
  type MyClassDto,
} from "@/types/api/class";
import { paginationSchema, type ListMeta } from "@/types/api/common";
