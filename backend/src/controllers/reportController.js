import crypto from 'crypto';
import { getSupabaseStatus } from '../config/supabase.js';
import { USER_ROLES } from '../config/collections.js';
import { AppError } from '../middleware/errorHandler.js';
import { agentOrchestrator } from '../orchestrator/agentOrchestrator.js';
import {
  createFoundItemReport,
  createLostItemReport,
  deleteOrCancelReportById,
  findReportById,
  listReports,
  toAuthorizedReport,
  toPublicReport,
  updateReportById,
} from '../services/reportService.js';
import { uploadItemImageToStorage } from '../services/storageService.js';
import {
  validateFoundReportInput,
  validateLostReportInput,
  validateReportPatchInput,
} from '../validators/reportValidators.js';

function assertDatabaseConfigured() {
  if (!getSupabaseStatus().configured) {
    throw new AppError(
      'Supabase is not configured on the backend. Add Supabase credentials to store reports and images.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
}

/**
 * POST /api/reports/lost
 */
export async function submitLostReport(req, res, next) {
  try {
    assertDatabaseConfigured();
    const validation = validateLostReportInput(req.body, req.file);
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 400, 'VALIDATION_ERROR');
    }

    const tempId = crypto.randomUUID();
    const imageInfo = req.file
      ? await uploadItemImageToStorage({
          file: req.file,
          userId: req.user.uid,
          reportType: 'lost',
          reportId: tempId,
        })
      : { imageUrl: '', storagePath: '' };

    const reportDoc = await createLostItemReport({
      userId: req.user.uid,
      data: validation.data,
      imageInfo,
    });

    // Trigger central AI orchestrator (Vision + Matching pipeline)
    const workflow = await agentOrchestrator.processReportSubmission({
      userId: req.user.uid,
      report: reportDoc,
      image: req.file
        ? {
            imageBuffer: req.file.buffer,
            mimeType: req.file.mimetype,
            fileName: req.file.originalname,
          }
        : {},
    });

    if (workflow.steps?.vision?.data) {
      reportDoc.visionAnalysis = workflow.steps.vision.data;
    }

    return res.status(201).json({
      success: true,
      report: toAuthorizedReport(reportDoc),
      workflow,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/reports/found
 */
export async function submitFoundReport(req, res, next) {
  try {
    assertDatabaseConfigured();
    const validation = validateFoundReportInput(req.body, req.file);
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 400, 'VALIDATION_ERROR');
    }

    const tempId = crypto.randomUUID();
    const imageInfo = req.file
      ? await uploadItemImageToStorage({
          file: req.file,
          userId: req.user.uid,
          reportType: 'found',
          reportId: tempId,
        })
      : { imageUrl: '', storagePath: '' };

    const reportDoc = await createFoundItemReport({
      userId: req.user.uid,
      data: validation.data,
      imageInfo,
    });

    const workflow = await agentOrchestrator.processReportSubmission({
      userId: req.user.uid,
      report: reportDoc,
      image: req.file
        ? {
            imageBuffer: req.file.buffer,
            mimeType: req.file.mimetype,
            fileName: req.file.originalname,
          }
        : {},
    });

    if (workflow.steps?.vision?.data) {
      reportDoc.visionAnalysis = workflow.steps.vision.data;
    }

    return res.status(201).json({
      success: true,
      report: toAuthorizedReport(reportDoc),
      workflow,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/reports
 * Public or authenticated listing with filters & pagination.
 */
export async function getReports(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      return res.status(200).json({
        success: true,
        configured: false,
        total: 0,
        page: 1,
        limit: 12,
        items: [],
      });
    }

    const {
      type = 'all',
      category = '',
      country = '',
      city = '',
      search = '',
      status = '',
      excludeCancelled = '',
      dateFrom = '',
      dateTo = '',
      lat = '',
      lng = '',
      radiusKm = '',
      mine = '',
      page = 1,
      limit = 12,
    } = req.query;

    let filterUserId = '';
    if (mine === 'true') {
      if (!req.user) {
        throw new AppError('Authentication required to view your reports.', 401, 'UNAUTHORIZED');
      }
      filterUserId = req.user.uid;
    }

    const result = await listReports({
      type,
      category,
      country,
      city,
      search,
      status,
      excludeCancelled: excludeCancelled === 'true',
      dateFrom,
      dateTo,
      lat,
      lng,
      radiusKm,
      userId: filterUserId,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      configured: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/reports/:id
 */
export async function getReportById(req, res, next) {
  try {
    assertDatabaseConfigured();
    const found = await findReportById(req.params.id);
    if (!found) {
      throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    const isOwnerOrAdmin =
      req.user && (found.doc.userId === req.user.uid || req.user.role === USER_ROLES.ADMIN);

    return res.status(200).json({
      success: true,
      report: isOwnerOrAdmin ? toAuthorizedReport(found.doc) : toPublicReport(found.doc),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/reports/:id
 */
export async function patchReport(req, res, next) {
  try {
    assertDatabaseConfigured();
    const found = await findReportById(req.params.id);
    if (!found) {
      throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    const isOwnerOrAdmin = found.doc.userId === req.user.uid || req.user.role === USER_ROLES.ADMIN;
    if (!isOwnerOrAdmin) {
      throw new AppError('You do not have permission to update this report.', 403, 'FORBIDDEN');
    }

    const validation = validateReportPatchInput(req.body);
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 400, 'VALIDATION_ERROR');
    }

    const updated = await updateReportById(found.collection, found.doc.id, validation.data);
    if (validation.data.status && validation.data.status !== found.doc.status) {
      await agentOrchestrator.notifyReportStatusChange({
        userId: found.doc.userId,
        reportId: found.doc.id,
        itemName: updated.itemName,
        newStatus: updated.status,
      });
    }
    return res.status(200).json({
      success: true,
      report: toAuthorizedReport(updated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/reports/:id
 */
export async function removeReport(req, res, next) {
  try {
    assertDatabaseConfigured();
    const found = await findReportById(req.params.id);
    if (!found) {
      throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    const isOwnerOrAdmin = found.doc.userId === req.user.uid || req.user.role === USER_ROLES.ADMIN;
    if (!isOwnerOrAdmin) {
      throw new AppError('You do not have permission to cancel this report.', 403, 'FORBIDDEN');
    }

    const cancelled = await deleteOrCancelReportById(found.collection, found.doc.id);
    await agentOrchestrator.notifyReportStatusChange({
      userId: found.doc.userId,
      reportId: found.doc.id,
      itemName: cancelled.itemName,
      newStatus: cancelled.status,
    });
    return res.status(200).json({
      success: true,
      report: toAuthorizedReport(cancelled),
    });
  } catch (error) {
    return next(error);
  }
}
