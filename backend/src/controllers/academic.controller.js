import { matchedData } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import * as academicService from '../services/academic.service.js';

export const getAcademic = asyncHandler(async (req, res) => {
  const data = await academicService.getAcademicSnapshot();
  res.status(200).json({ success: true, data });
});

export const runAction = asyncHandler(async (req, res) => {
  const { args, revision } = matchedData(req, { locations: ['body'] });
  const data = await academicService.runAcademicAction(req.params.action, args, req.user, req, revision);
  res.status(200).json({
    success: true,
    message: data.result.message,
    data,
  });
});
