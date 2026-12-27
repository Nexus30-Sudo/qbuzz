import { Controller } from '@nestjs/common';
import { routes, type RouteQuery, type RouteResponse } from '@qbuzz/contracts';
import { Input, Route } from '../../common/route.decorator.js';
import { FeedbackService } from './feedback.service.js';

@Controller()
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Route(routes.feedbackList)
  list(
    @Input('query') query: RouteQuery<typeof routes.feedbackList>,
  ): Promise<RouteResponse<typeof routes.feedbackList>> {
    return this.feedback.list(query);
  }

  @Route(routes.feedbackSummary)
  summary(
    @Input('query') query: RouteQuery<typeof routes.feedbackSummary>,
  ): Promise<RouteResponse<typeof routes.feedbackSummary>> {
    return this.feedback.summary(query);
  }
}
